
import re

from rag.embeddings import embed_query
from rag.vector_store import search_similar_chunks
from rag.generator import generate_answer
from rag.models import DEFAULT_MODEL_ID, validate_model_id


GENERATION_INTENT_RE = re.compile(
    r"\b(?:write|generate|create|make|build|implement|code|example|sample|program|function|script|file)\b",
    re.IGNORECASE,
)
CODE_OR_MARKDOWN_TERM_RE = re.compile(
    r"(?:\b(?:code|c\+\+|cpp|python|java|javascript|typescript|html|css|sql|bash|shell|markdown|readme|md|program|function|script|algorithm)\b|\.md\b)",
    re.IGNORECASE,
)


def is_code_or_markdown_request(question: str) -> bool:
    return bool(
        GENERATION_INTENT_RE.search(question)
        and CODE_OR_MARKDOWN_TERM_RE.search(question)
    )


def ask_question(
    question: str,
    user_id: str,
    document_id: str = None,
    match_count: int = 5,
    model_id: str = DEFAULT_MODEL_ID,
) -> dict:
    """
    Complete RAG pipeline:
    1. Embed the user's question.
    2. Retrieve relevant chunks from Supabase.
    3. Build context from retrieved chunks.
    4. Generate an answer using the selected approved LLM.
    """
    validated_model_id = validate_model_id(model_id)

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
        if is_code_or_markdown_request(question):
            answer = generate_answer(
                question=question,
                context=(
                    "No document excerpts were retrieved. This is a general "
                    "code or Markdown file generation request, so produce a "
                    "complete, self-contained result."
                ),
                model_id=validated_model_id,
            )
            return {
                "answer": answer,
                "sources": [],
                "model": validated_model_id,
            }

        return {
            "answer": "No relevant information was found in the uploaded documents.",
            "sources": [],
            "model": validated_model_id,
        }

    # 3. Combine retrieved chunks into context
    context = "\n\n".join(
        chunk["content"] for chunk in retrieved_chunks
    )

    # 4. Generate answer using the selected LLM
    answer = generate_answer(
        question=question,
        context=context,
        model_id=validated_model_id,
    )

    return {
        "answer": answer,
        "sources": retrieved_chunks,
        "model": validated_model_id,
    }
