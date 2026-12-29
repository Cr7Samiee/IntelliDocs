import json
import logging
import time

from services.supabase_client import supabase


logger = logging.getLogger(__name__)

EMBEDDING_DIMENSION = 768
# Typical documents fit in a single insert request; very large documents are
# split so a single PostgREST payload cannot grow without bound.
CHUNK_INSERT_BATCH_SIZE = 500
CHUNK_INSERT_MAX_ATTEMPTS = 3
CHUNK_INSERT_RETRY_BASE_DELAY_SECONDS = 0.5


def _is_retryable_error(error: Exception) -> bool:
    """Return True for transient network/PostgREST failures."""

    status = getattr(error, "status_code", None)

    if status is None:
        response = getattr(error, "response", None)
        status = getattr(response, "status_code", None)

    if isinstance(status, int):
        return status in {408, 425, 429} or status >= 500

    code = getattr(error, "code", None)
    if isinstance(code, str) and code.isdigit():
        numeric_code = int(code)
        return numeric_code in {408, 425, 429} or numeric_code >= 500

    if isinstance(error, (TimeoutError, ConnectionError)):
        return True

    message = str(error).lower()
    return any(
        token in message
        for token in (
            "timeout",
            "timed out",
            "connection",
            "temporarily unavailable",
            "bad gateway",
            "service unavailable",
            "gateway timeout",
            "too many requests",
        )
    )


def _insert_batch(records: list[dict]) -> None:
    """Insert one batch with bounded retries and no row-echo payload."""

    for attempt in range(1, CHUNK_INSERT_MAX_ATTEMPTS + 1):
        try:
            (
                supabase
                .table("document_chunks")
                .insert(records, returning="minimal")
                .execute()
            )
            return
        except Exception as error:
            if (
                attempt >= CHUNK_INSERT_MAX_ATTEMPTS
                or not _is_retryable_error(error)
            ):
                raise

            delay = (
                CHUNK_INSERT_RETRY_BASE_DELAY_SECONDS
                * (2 ** (attempt - 1))
            )
            logger.warning(
                "document_chunks_insert_retry %s",
                json.dumps(
                    {
                        "attempt": attempt,
                        "max_attempts": CHUNK_INSERT_MAX_ATTEMPTS,
                        "batch_size": len(records),
                        "delay_seconds": delay,
                        "error": repr(error),
                    },
                    sort_keys=True,
                ),
            )
            time.sleep(delay)


def store_document_chunks(
    document_id: str,
    chunks: list,
    embeddings: list[list[float]],
) -> int:
    """
    Store document chunks and their embeddings in Supabase.

    Records are validated up front, inserted in bounded batches so payloads
    and PostgREST request times stay reasonable, and retried on transient
    failures. Chunk order is preserved through the records and chunk_index.
    """

    if not document_id:
        raise ValueError("Document ID is required.")

    if not chunks:
        raise ValueError("No chunks provided.")

    if len(chunks) != len(embeddings):
        raise ValueError(
            "The number of chunks must match the number of embeddings."
        )

    records = []

    for index, (chunk, embedding) in enumerate(zip(chunks, embeddings)):
        if len(embedding) != EMBEDDING_DIMENSION:
            raise ValueError(
                f"Embedding at index {index} must have "
                f"{EMBEDDING_DIMENSION} dimensions."
            )

        records.append({
            "document_id": document_id,
            "content": chunk.page_content.replace("\x00", ""),
            "embedding": embedding,
            "chunk_index": index,
        })

    for start in range(0, len(records), CHUNK_INSERT_BATCH_SIZE):
        _insert_batch(records[start:start + CHUNK_INSERT_BATCH_SIZE])

    return len(records)


def delete_document_chunks(document_id: str) -> None:
    """Delete all chunks belonging to a document."""

    if not document_id:
        raise ValueError("Document ID is required.")

    (
        supabase
        .table("document_chunks")
        .delete()
        .eq("document_id", document_id)
        .execute()
    )


def search_similar_chunks(
    query_embedding: list[float],
    user_id: str,
    match_count: int = 5,
    document_id: str | None = None,
) -> list[dict]:
    """
    Retrieve the most similar document chunks from Supabase.
    """

    if not query_embedding or len(query_embedding) != EMBEDDING_DIMENSION:
        raise ValueError(
            f"Query embedding must contain {EMBEDDING_DIMENSION} dimensions."
        )

    if not user_id:
        raise ValueError("User ID is required.")

    if not 1 <= match_count <= 50:
        raise ValueError("Match count must be between 1 and 50.")

    params = {
        "p_query_embedding": query_embedding,
        "p_user_id": user_id,
        "p_match_count": match_count,
        "p_document_id": document_id,
    }

    response = supabase.rpc(
        "match_document_chunks",
        params
    ).execute()

    return response.data
