
from functools import lru_cache

from langchain_huggingface import HuggingFaceEmbeddings


MODEL_NAME = "BAAI/bge-base-en-v1.5"


@lru_cache(maxsize=1)
def get_embedding_model() -> HuggingFaceEmbeddings:
    """
    Initialize and return the cached Hugging Face embedding model.
    """

    return HuggingFaceEmbeddings(
        model_name=MODEL_NAME,
        model_kwargs={"device": "cpu"},
        encode_kwargs={"normalize_embeddings": True},
    )


def embed_documents(texts: list[str]) -> list[list[float]]:
    """
    Convert multiple text chunks into embedding vectors.
    """

    if not texts:
        raise ValueError("No text provided for embedding.")

    model = get_embedding_model()

    embeddings = model.embed_documents(texts)

    return embeddings


def embed_query(query: str) -> list[float]:
    """
    Convert a user query into an embedding vector.
    """

    if not query.strip():
        raise ValueError("Query cannot be empty.")

    model = get_embedding_model()

    return model.embed_query(query)
