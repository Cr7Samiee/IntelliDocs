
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
            "content": chunk.page_content.replace("\x00", ""),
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

def search_similar_chunks(
    query_embedding: list[float],
    user_id: str,
    match_count: int = 5,
    document_id: str | None = None,
) -> list[dict]:
    """
    Retrieve the most similar document chunks from Supabase.
    """

    if not query_embedding or len(query_embedding) != 768:
        raise ValueError("Query embedding must contain 768 dimensions.")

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
