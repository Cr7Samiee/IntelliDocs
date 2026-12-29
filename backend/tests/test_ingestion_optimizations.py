import json
import logging
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import pytest
from langchain_core.documents import Document

from rag import chunker, embeddings, ingestion, loader, vector_store


class FakeTableQuery:
    def __init__(self, client):
        self.client = client
        self.action = None
        self.payload = None
        self.kwargs = {}
        self.filters = {}

    def insert(self, records, **kwargs):
        self.action = "insert"
        self.payload = records
        self.kwargs = kwargs
        return self

    def delete(self):
        self.action = "delete"
        return self

    def eq(self, column, value):
        self.filters[column] = value
        return self

    def execute(self):
        self.client.calls.append(
            (self.action, self.payload, self.kwargs, dict(self.filters))
        )

        if self.client.failures:
            error = self.client.failures.pop(0)
            if error is not None:
                raise error

        return SimpleNamespace(data=None)


class FakeSupabase:
    def __init__(self, failures=None):
        self.calls = []
        self.failures = list(failures or [])

    def table(self, name):
        assert name == "document_chunks"
        return FakeTableQuery(self)


def make_chunks(count):
    return [
        SimpleNamespace(page_content=f"chunk {index}")
        for index in range(count)
    ]


def test_chunker_defaults_match_ragas_configuration():
    assert chunker.CHUNK_SIZE == 200
    assert chunker.CHUNK_OVERLAP == 40


def test_chunker_preserves_order_metadata_and_skips_empty_pages():
    documents = [
        Document(
            page_content="First page paragraph.\n\nSecond paragraph here.",
            metadata={"page": 1, "filename": "sample.pdf"},
        ),
        Document(page_content="   \n  ", metadata={"page": 2}),
        Document(
            page_content="Third page content that is long enough to keep.",
            metadata={"page": 3, "filename": "sample.pdf"},
        ),
    ]

    chunks = chunker.chunk_documents(documents)

    assert chunks
    page_order = [chunk.metadata["page"] for chunk in chunks]
    assert page_order == sorted(page_order)
    assert set(page_order) == {1, 3}
    assert all(chunk.metadata["filename"] == "sample.pdf" for chunk in chunks)
    assert all(len(chunk.page_content) <= 200 for chunk in chunks)
    combined = " ".join(chunk.page_content for chunk in chunks)
    assert "First page paragraph." in combined
    assert "Third page content" in combined


def test_chunker_returns_empty_list_when_all_documents_are_blank():
    assert chunker.chunk_documents(
        [Document(page_content="   ", metadata={})]
    ) == []


def test_embedding_configuration_keeps_bge_base_and_768_dimensions():
    assert embeddings.MODEL_NAME == "BAAI/bge-base-en-v1.5"
    assert embeddings.EMBEDDING_DIMENSION == 768


def test_embedding_vector_is_validated_and_normalized():
    raw = np.zeros(768, dtype=np.float32)
    raw[0] = 3.0
    raw[1] = 4.0

    vector = embeddings._to_normalized_vector(raw)

    assert len(vector) == 768
    assert vector[0] == pytest.approx(0.6)
    assert vector[1] == pytest.approx(0.8)
    assert np.linalg.norm(vector) == pytest.approx(1.0)

    with pytest.raises(ValueError, match="768-dimensional"):
        embeddings._to_normalized_vector([0.1] * 384)

    with pytest.raises(ValueError, match="zero norm"):
        embeddings._to_normalized_vector([0.0] * 768)


def test_embed_documents_uses_configured_batch_size(monkeypatch):
    captured = {}

    class FakeModel:
        def embed(self, texts, batch_size):
            captured["batch_size"] = batch_size
            captured["count"] = len(texts)
            return [np.ones(768, dtype=np.float32) for _ in texts]

    monkeypatch.setattr(
        embeddings,
        "get_embedding_model",
        lambda: FakeModel(),
    )

    result = embeddings.embed_documents(["first", "second"])

    assert captured == {
        "batch_size": embeddings.EMBED_BATCH_SIZE,
        "count": 2,
    }
    assert len(result) == 2
    assert len(result[0]) == 768
    assert np.linalg.norm(result[0]) == pytest.approx(1.0)


def test_store_chunks_inserts_in_batches_without_echoing_rows(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(vector_store, "supabase", fake)
    monkeypatch.setattr(vector_store, "CHUNK_INSERT_BATCH_SIZE", 100)

    chunks = make_chunks(250)
    vec = [0.1] * 768
    stored = vector_store.store_document_chunks(
        "doc-1",
        chunks,
        [vec for _ in range(250)],
    )

    assert stored == 250
    assert [call[1] and len(call[1]) for call in fake.calls] == [
        100,
        100,
        50,
    ]
    assert all(call[2] == {"returning": "minimal"} for call in fake.calls)

    indexes = [
        record["chunk_index"]
        for call in fake.calls
        for record in call[1]
    ]
    assert indexes == list(range(250))


def test_store_chunks_rejects_wrong_embedding_dimension_before_insert(
    monkeypatch,
):
    fake = FakeSupabase()
    monkeypatch.setattr(vector_store, "supabase", fake)

    with pytest.raises(ValueError, match="768 dimensions"):
        vector_store.store_document_chunks(
            "doc-1",
            make_chunks(1),
            [[0.1] * 384],
        )

    assert fake.calls == []


def test_store_chunks_retries_transient_failures(monkeypatch):
    fake = FakeSupabase(failures=[TimeoutError("timed out"), None])
    monkeypatch.setattr(vector_store, "supabase", fake)
    monkeypatch.setattr(vector_store.time, "sleep", lambda seconds: None)

    stored = vector_store.store_document_chunks(
        "doc-1",
        make_chunks(1),
        [[0.1] * 768],
    )

    assert stored == 1
    assert len(fake.calls) == 2


def test_store_chunks_does_not_retry_client_errors(monkeypatch):
    class BadRequest(Exception):
        status_code = 400

    fake = FakeSupabase(failures=[BadRequest("invalid input")])
    monkeypatch.setattr(vector_store, "supabase", fake)
    monkeypatch.setattr(vector_store.time, "sleep", lambda seconds: None)

    with pytest.raises(BadRequest):
        vector_store.store_document_chunks(
            "doc-1",
            make_chunks(1),
            [[0.1] * 768],
        )

    assert len(fake.calls) == 1


def test_process_document_logs_stage_metrics_and_returns_counts(
    monkeypatch,
    caplog,
):
    documents = [
        Document(page_content="A" * 300, metadata={"page": 1}),
        Document(page_content="B" * 100, metadata={"page": 2}),
    ]
    embed_calls = []
    store_calls = []

    monkeypatch.setattr(ingestion, "load_document", lambda path: documents)

    def fake_embed(texts):
        embed_calls.append(list(texts))
        return [[0.1] * 768 for _ in texts]

    monkeypatch.setattr(ingestion, "embed_documents", fake_embed)

    def fake_store(document_id, chunks, embeddings):
        store_calls.append((document_id, len(chunks), len(embeddings)))
        return len(chunks)

    monkeypatch.setattr(ingestion, "store_document_chunks", fake_store)

    with caplog.at_level(logging.INFO, logger="rag.ingestion"):
        result = ingestion.process_document(
            Path("sample.pdf"),
            "doc-1",
            before_store=lambda: True,
        )

    assert result is not None
    assert result["pages"] == 2
    assert result["characters"] == 400
    assert result["chunks"] == len(embed_calls[0])
    assert store_calls == [("doc-1", result["chunks"], result["chunks"])]

    for key in (
        "extract_ms",
        "chunk_ms",
        "embed_ms",
        "store_ms",
        "total_ms",
        "embedding_batch_size",
        "embedding_dimension",
    ):
        assert key in result

    completed_messages = [
        record.getMessage()
        for record in caplog.records
        if "document_processing_completed" in record.getMessage()
    ]
    assert len(completed_messages) == 1
    payload = json.loads(completed_messages[0].split(" ", 1)[1])
    assert payload["pages"] == 2
    assert payload["chunks"] == result["chunks"]


def test_process_document_cancels_before_storage_when_document_removed(
    monkeypatch,
    caplog,
):
    monkeypatch.setattr(
        ingestion,
        "load_document",
        lambda path: [
            Document(page_content="Some content", metadata={"page": 1})
        ],
    )
    monkeypatch.setattr(
        ingestion,
        "embed_documents",
        lambda texts: [[0.1] * 768 for _ in texts],
    )

    def fail_store(**kwargs):
        raise AssertionError("storage must not run for cancelled documents")

    monkeypatch.setattr(ingestion, "store_document_chunks", fail_store)

    with caplog.at_level(logging.INFO, logger="rag.ingestion"):
        result = ingestion.process_document(
            Path("sample.pdf"),
            "doc-1",
            before_store=lambda: False,
        )

    assert result is None
    assert any(
        "document_processing_cancelled" in record.getMessage()
        for record in caplog.records
    )


def test_process_document_replaces_existing_chunks_after_embedding(
    monkeypatch,
):
    events = []

    monkeypatch.setattr(
        ingestion,
        "load_document",
        lambda path: [
            Document(page_content="Some content", metadata={"page": 1})
        ],
    )
    monkeypatch.setattr(
        ingestion,
        "embed_documents",
        lambda texts: (
            events.append("embed") or [[0.1] * 768 for _ in texts]
        ),
    )
    monkeypatch.setattr(
        ingestion,
        "delete_document_chunks",
        lambda document_id: events.append(("delete", document_id)),
    )
    monkeypatch.setattr(
        ingestion,
        "store_document_chunks",
        lambda **kwargs: events.append("store") or len(kwargs["chunks"]),
    )

    result = ingestion.process_document(
        Path("sample.pdf"),
        "doc-1",
        replace_existing=True,
    )

    assert result["chunks"] >= 1
    assert events == ["embed", ("delete", "doc-1"), "store"]


def test_text_loader_sanitizes_nul_bytes_once(tmp_path):
    path = tmp_path / "content.txt"
    path.write_bytes(b"Hello\x00 world\n\nSecond paragraph.")

    documents = loader.load_document(path)

    assert len(documents) == 1
    assert documents[0].page_content == "Hello world\n\nSecond paragraph."


def test_document_ownership_filters_are_preserved(monkeypatch):
    from api import documents as documents_api

    filters = []

    class Query:
        def select(self, columns):
            return self

        def eq(self, column, value):
            filters.append((column, value))
            return self

        def limit(self, value):
            return self

        def execute(self):
            return SimpleNamespace(data=[{"id": "doc-1"}])

    class Client:
        def table(self, name):
            assert name == "documents"
            return Query()

    monkeypatch.setattr(documents_api, "supabase", Client())

    assert documents_api._document_exists("doc-1", "user-a") is True
    assert filters == [
        ("id", "doc-1"),
        ("user_id", "user-a"),
    ]


def test_upload_persistence_records_owner_and_user_folder(monkeypatch):
    from api import documents as documents_api

    uploaded = {}
    inserted = {}

    class StorageBucket:
        def upload(self, path, file_bytes, options):
            uploaded["path"] = path
            uploaded["bytes"] = file_bytes
            uploaded["options"] = options

    class Storage:
        def from_(self, bucket):
            return StorageBucket()

    class Query:
        def insert(self, payload):
            inserted.update(payload)
            return self

        def execute(self):
            return SimpleNamespace(data=None)

    class Client:
        def __init__(self):
            self.storage = Storage()

        def table(self, name):
            assert name == "documents"
            return Query()

    monkeypatch.setattr(documents_api, "supabase", Client())

    documents_api._save_uploaded_document(
        storage_path="user-a/doc-1/note.txt",
        file_bytes=b"hello",
        content_type="text/plain",
        document_id="doc-1",
        clerk_user_id="user-a",
        filename="note.txt",
        extension=".txt",
    )

    assert uploaded["path"] == "user-a/doc-1/note.txt"
    assert inserted["user_id"] == "user-a"
    assert inserted["id"] == "doc-1"
    assert inserted["status"] == "processing"
