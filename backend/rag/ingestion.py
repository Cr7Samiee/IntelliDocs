import json
import logging
import threading
from collections.abc import Callable
from pathlib import Path
from time import perf_counter

from rag.chunker import CHUNK_OVERLAP, CHUNK_SIZE, chunk_documents
from rag.embeddings import (
    EMBED_BATCH_SIZE,
    EMBEDDING_DIMENSION,
    MODEL_NAME,
    embed_documents,
)
from rag.loader import load_document
from rag.vector_store import (
    CHUNK_INSERT_BATCH_SIZE,
    delete_document_chunks,
    store_document_chunks,
)


logger = logging.getLogger(__name__)

# Serialize CPU-heavy ingestion jobs. Background uploads still return to the
# client immediately, but two large documents will not load/embed at the same
# time and multiply memory usage on a small Render instance.
_INGESTION_LOCK = threading.Lock()


def _log(event: str, payload: dict) -> None:
    logger.info("%s %s", event, json.dumps(payload, sort_keys=True))


def process_document(
    file_path: str | Path,
    document_id: str,
    *,
    chunk_size: int = CHUNK_SIZE,
    chunk_overlap: int = CHUNK_OVERLAP,
    replace_existing: bool = False,
    before_store: Callable[[], bool] | None = None,
) -> dict | None:
    """
    Run the full document ingestion pipeline with per-stage timing logs.

    Returns None when ``before_store`` reports that the document is no longer
    valid (for example, the user deleted it while it was processing).
    """

    if not document_id:
        raise ValueError("Document ID is required.")

    with _INGESTION_LOCK:
        started = perf_counter()
        path = Path(file_path)
        filename = path.name

        extract_started = perf_counter()
        loaded_documents = load_document(path)
        extract_ms = (perf_counter() - extract_started) * 1000

        pages = len(loaded_documents)
        characters = sum(
            len(document.page_content)
            for document in loaded_documents
        )

        _log(
            "document_extraction_completed",
            {
                "document_id": document_id,
                "filename": filename,
                "pages": pages,
                "characters": characters,
                "extract_ms": round(extract_ms, 1),
            },
        )

        chunk_started = perf_counter()
        chunks = chunk_documents(
            loaded_documents,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )
        chunk_ms = (perf_counter() - chunk_started) * 1000

        # Release the page-level Documents before loading the embedding model.
        del loaded_documents

        if not chunks:
            raise ValueError("No readable text found in document.")

        _log(
            "document_chunking_completed",
            {
                "document_id": document_id,
                "filename": filename,
                "chunk_size": chunk_size,
                "chunk_overlap": chunk_overlap,
                "chunks": len(chunks),
                "chunk_ms": round(chunk_ms, 1),
            },
        )

        embed_started = perf_counter()
        embeddings = embed_documents([
            chunk.page_content for chunk in chunks
        ])
        embed_ms = (perf_counter() - embed_started) * 1000

        _log(
            "document_embedding_completed",
            {
                "document_id": document_id,
                "filename": filename,
                "chunks": len(embeddings),
                "embedding_model": MODEL_NAME,
                "embedding_dimension": EMBEDDING_DIMENSION,
                "embedding_batch_size": EMBED_BATCH_SIZE,
                "embed_ms": round(embed_ms, 1),
            },
        )

        if before_store is not None and not before_store():
            _log(
                "document_processing_cancelled",
                {
                    "document_id": document_id,
                    "filename": filename,
                    "reason": "document_missing_or_not_owned",
                },
            )
            return None

        store_started = perf_counter()
        if replace_existing:
            delete_document_chunks(document_id)

        stored_chunks = store_document_chunks(
            document_id=document_id,
            chunks=chunks,
            embeddings=embeddings,
        )
        store_ms = (perf_counter() - store_started) * 1000

        insert_batches = (
            (stored_chunks + CHUNK_INSERT_BATCH_SIZE - 1)
            // CHUNK_INSERT_BATCH_SIZE
        )

        _log(
            "document_storage_completed",
            {
                "document_id": document_id,
                "filename": filename,
                "chunks": stored_chunks,
                "insert_batch_size": CHUNK_INSERT_BATCH_SIZE,
                "insert_batches": insert_batches,
                "replaced_existing": replace_existing,
                "store_ms": round(store_ms, 1),
            },
        )

        total_ms = (perf_counter() - started) * 1000

        metrics = {
            "document_id": document_id,
            "filename": filename,
            "pages": pages,
            "characters": characters,
            "chunks": stored_chunks,
            "embedding_model": MODEL_NAME,
            "embedding_dimension": EMBEDDING_DIMENSION,
            "embedding_batch_size": EMBED_BATCH_SIZE,
            "extract_ms": round(extract_ms, 1),
            "chunk_ms": round(chunk_ms, 1),
            "embed_ms": round(embed_ms, 1),
            "store_ms": round(store_ms, 1),
            "total_ms": round(total_ms, 1),
        }
        _log("document_processing_completed", metrics)

        return metrics
