from functools import lru_cache

from fastembed import TextEmbedding


MODEL_NAME = "BAAI/bge-base-en-v1.5"
EMBED_BATCH_SIZE = 32


@lru_cache(maxsize=1)
def get_embedding_model() -> TextEmbedding:
    """
    Initialize and return the cached lightweight ONNX embedding model.

    Uses fastembed (quantized ONNX on CPU) instead of PyTorch so indexing
    stays fast and memory usage stays low on CPU-only hosts like Render.
    """

    return TextEmbedding(model_name=MODEL_NAME)


def embed_documents(texts: list[str]) -> list[list[float]]:
    """
    Convert multiple text chunks into embedding vectors.
    """

    if not texts:
        raise ValueError("No text provided for embedding.")

    model = get_embedding_model()

    embeddings = model.embed(texts, batch_size=EMBED_BATCH_SIZE)

    return [embedding.tolist() for embedding in embeddings]


def embed_query(query: str) -> list[float]:
    """
    Convert a user query into an embedding vector.
    """

    if not query.strip():
        raise ValueError("Query cannot be empty.")

    model = get_embedding_model()

    embedding = next(iter(model.query_embed(query)))

    return embedding.tolist()
