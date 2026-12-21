
from services.supabase_client import supabase


def store_document_chunks(
    document_id: str,
    chunks: list,
    embeddings: list[list[float]],
) -> int:
    """
    Store document chunks and their embeddings in Supabase.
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

        if len(embedding) != 768:
            raise ValueError(
                f"Embedding at index {index} must have 768 dimensions."
            )

        records.append({
            "document_id": document_id,
            "content": chunk.page_content,
            "embedding": embedding,
            "chunk_index": index,
        })

    response = (
        supabase
        .table("document_chunks")
        .insert(records)
        .execute()
    )

    return len(response.data)
