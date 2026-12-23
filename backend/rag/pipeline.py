
from rag.embeddings import embed_query
from rag.vector_store import search_similar_chunks
from rag.generator import generate_answer


def ask_question(
    question: str,
    user_id: str,
    document_id: str = None,
    match_count: int = 5,
) -> dict:
    """
    Complete RAG pipeline:
    1. Embed the user's question.
    2. Retrieve relevant chunks from Supabase.
    3. Build context from retrieved chunks.
    4. Generate an answer using the LLM.
    """

    # 1. Convert question into an embedding
    query_embedding = embed_query(question)

    # 2. Retrieve relevant chunks
    retrieved_chunks = search_similar_chunks(
        query_embedding=query_embedding,
        user_id=user_id,
        match_count=match_count,
        document_id=document_id,
    )

    if not retrieved_chunks:
        return {
            "answer": "No relevant information was found in the uploaded documents.",
            "sources": [],
        }

    # 3. Combine retrieved chunks into context
    context = "\n\n".join(
        chunk["content"] for chunk in retrieved_chunks
    )

    # 4. Generate answer using the LLM
    answer = generate_answer(
        question=question,
        context=context,
    )

    return {
        "answer": answer,
        "sources": retrieved_chunks,
    }
