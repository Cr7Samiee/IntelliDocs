from functools import lru_cache

from fastembed import TextEmbedding


# Lightweight 384-dim model that fits comfortably on 512 MB Render instances.
MODEL_NAME = "BAAI/bge-small-en-v1.5"

# The Supabase schema stores 768-dim vectors, so 384-dim embeddings are
# zero-padded. Zero padding preserves cosine similarity between vectors.
EMBEDDING_DIMENSION = 768
EMBED_BATCH_SIZE = 16


@lru_cache(maxsize=1)
def get_embedding_model() -> TextEmbedding:
    """
    Initialize and return the cached lightweight ONNX embedding model.

    Uses fastembed (quantized ONNX on CPU) instead of PyTorch so indexing
    stays fast and memory usage stays low on CPU-only hosts like Render.
    """

    return TextEmbedding(model_name=MODEL_NAME)


def _to_stored_embedding(embedding) -> list[float]:
    """Convert an ONNX embedding to the schema's 768-dim vector."""

    values = embedding.tolist()

    if len(values) > EMBEDDING_DIMENSION:
        raise ValueError(
            f"Embedding has {len(values)} dimensions; "
            f"expected at most {EMBEDDING_DIMENSION}."
        )

    if len(values) < EMBEDDING_DIMENSION:
        values.extend([0.0] * (EMBEDDING_DIMENSION - len(values)))

    return values


def embed_documents(texts: list[str]) -> list[list[float]]:
    """
    Convert multiple text chunks into embedding vectors.
    """

    if not texts:
        raise ValueError("No text provided for embedding.")

    model = get_embedding_model()

    embeddings = model.embed(texts, batch_size=EMBED_BATCH_SIZE)

    return [_to_stored_embedding(embedding) for embedding in embeddings]


def embed_query(query: str) -> list[float]:
    """
    Convert a user query into an embedding vector.
    """

    if not query.strip():
        raise ValueError("Query cannot be empty.")

    model = get_embedding_model()

    embedding = next(iter(model.query_embed(query)))

    return _to_stored_embedding(embedding)
