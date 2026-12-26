from services.storage_usage import (
    resolve_document_size,
    resolve_documents_storage,
)


class FakeStorage:
    def __init__(self, metadata=None, errors=None):
        self.metadata = metadata or {}
        self.errors = set(errors or [])
        self.requested_paths = []

    def info(self, path):
        self.requested_paths.append(path)

        if path in self.errors:
            raise RuntimeError("storage object missing")

        return self.metadata.get(path)


def test_uses_stored_size_without_touching_storage():
    storage = FakeStorage()

    size = resolve_document_size(
        {
            "id": "doc-1",
            "user_id": "user_a",
            "size_bytes": 115439,
            "file_path": "user_a/doc-1/file.pdf",
        },
        "user_a",
        storage=storage,
    )

    assert size == 115439
    assert storage.requested_paths == []


def test_zero_or_missing_size_falls_back_to_owned_storage_metadata():
    path = "user_a/doc-1/file.pdf"
    storage = FakeStorage(metadata={path: {"size": 4246503}})

    for stored in (None, 0, "0"):
        size = resolve_document_size(
            {
                "id": "doc-1",
                "user_id": "user_a",
                "size_bytes": stored,
                "file_path": path,
            },
            "user_a",
            storage=storage,
        )
        assert size == 4246503

    assert storage.requested_paths == [path, path, path]


def test_nested_storage_metadata_size_is_supported():
    path = "user_a/doc-1/file.pdf"
    storage = FakeStorage(
        metadata={path: {"metadata": {"size": 2048}}}
    )

    size = resolve_document_size(
        {
            "id": "doc-1",
            "size_bytes": 0,
            "file_path": path,
        },
        "user_a",
        storage=storage,
    )

    assert size == 2048


def test_never_queries_storage_for_paths_outside_user_folder():
    storage = FakeStorage(
        metadata={"test/sample.pdf": {"size": 999999}},
    )

    size = resolve_document_size(
        {
            "id": "legacy-doc",
            "user_id": "user_b",
            "size_bytes": 0,
            "file_path": "test/sample.pdf",
        },
        "user_b",
        storage=storage,
    )

    assert size is None
    assert storage.requested_paths == []


def test_never_accepts_row_explicitly_owned_by_another_user():
    storage = FakeStorage(
        metadata={"user_a/doc-1/file.pdf": {"size": 123}},
    )

    size = resolve_document_size(
        {
            "id": "doc-1",
            "user_id": "user_b",
            "size_bytes": 123,
            "file_path": "user_a/doc-1/file.pdf",
        },
        "user_a",
        storage=storage,
    )

    assert size is None
    assert storage.requested_paths == []


def test_storage_lookup_failure_or_invalid_metadata_returns_none():
    missing_path = "user_a/doc-1/missing.pdf"
    invalid_path = "user_a/doc-2/invalid.pdf"
    storage = FakeStorage(
        metadata={invalid_path: {"size": "not-a-number"}},
        errors={missing_path},
    )

    failed = resolve_document_size(
        {
            "id": "doc-1",
            "size_bytes": 0,
            "file_path": missing_path,
        },
        "user_a",
        storage=storage,
    )
    invalid = resolve_document_size(
        {
            "id": "doc-2",
            "size_bytes": 0,
            "file_path": invalid_path,
        },
        "user_a",
        storage=storage,
    )

    assert failed is None
    assert invalid is None


def test_negative_stored_size_is_not_treated_as_valid():
    storage = FakeStorage()

    assert (
        resolve_document_size(
            {
                "id": "doc-1",
                "size_bytes": -5,
                "file_path": "",
            },
            "user_a",
            storage=storage,
        )
        is None
    )


def test_storage_usage_sums_only_measurable_owned_documents():
    storage = FakeStorage(
        metadata={
            "user_a/doc-2/file.pdf": {"size": 5000},
            "user_b/doc-9/other.pdf": {"size": 8000},
        },
    )

    result = resolve_documents_storage(
        "user_a",
        [
            {
                "id": "doc-1",
                "user_id": "user_a",
                "size_bytes": 115439,
                "file_path": "user_a/doc-1/file.pdf",
            },
            {
                "id": "doc-2",
                "user_id": "user_a",
                "size_bytes": 0,
                "file_path": "user_a/doc-2/file.pdf",
            },
        ],
        storage=storage,
    )

    assert result["complete"] is True
    assert result["unmeasured_document_ids"] == []
    assert result["known_bytes"] == 120439
    assert result["storage_used"] == 120439
    assert [doc["size_bytes"] for doc in result["documents"]] == [
        115439,
        5000,
    ]
    assert storage.requested_paths == ["user_a/doc-2/file.pdf"]


def test_storage_usage_is_unavailable_when_any_document_is_unmeasured():
    storage = FakeStorage(errors={"user_a/doc-2/missing.pdf"})

    result = resolve_documents_storage(
        "user_a",
        [
            {
                "id": "doc-1",
                "size_bytes": 115439,
                "file_path": "user_a/doc-1/file.pdf",
            },
            {
                "id": "doc-2",
                "size_bytes": 0,
                "file_path": "user_a/doc-2/missing.pdf",
            },
        ],
        storage=storage,
    )

    assert result["complete"] is False
    assert result["known_bytes"] == 115439
    assert result["storage_used"] is None
    assert result["unmeasured_document_ids"] == ["doc-2"]
    assert result["documents"][0]["size_bytes"] == 115439
    assert result["documents"][1]["size_bytes"] is None


def test_empty_document_list_has_zero_storage():
    result = resolve_documents_storage(
        "user_a",
        [],
        storage=FakeStorage(),
    )

    assert result["complete"] is True
    assert result["known_bytes"] == 0
    assert result["storage_used"] == 0
    assert result["unmeasured_document_ids"] == []
