import json
import logging
import threading
from functools import lru_cache
from time import perf_counter

import numpy as np
from fastembed import TextEmbedding


logger = logging.getLogger(__name__)

# Keep the model required by the existing RAG experiments / Supabase schema.
MODEL_NAME = "BAAI/bge-base-en-v1.5"
EMBEDDING_DIMENSION = 768

# Benchmarked on CPU-only ONNX Runtime: batch 8 matches larger batches while
# keeping peak memory lower, which matters on Render instances.
EMBED_BATCH_SIZE = 8

_model_init_lock = threading.Lock()


@lru_cache(maxsize=1)
def _create_embedding_model() -> TextEmbedding:
    """Create the ONNX embedding model once per process.

    fastembed's default ``cuda="auto"`` uses the CUDA ONNX Runtime provider
    when it is installed and a GPU is available, and falls back to the CPU
    provider otherwise. Production (Render) uses CPU only.
    """

    started = perf_counter()
    model = TextEmbedding(model_name=MODEL_NAME)

    try:
        import onnxruntime as ort

        providers = ort.get_available_providers()
        device = (
            "cuda"
            if "CUDAExecutionProvider" in providers
            else "cpu"
        )
    except Exception:
        device = "unknown"

    logger.info(
        "embedding_model_loaded %s",
        json.dumps(
            {
                "model": MODEL_NAME,
                "device": device,
                "dimension": EMBEDDING_DIMENSION,
                "load_ms": round((perf_counter() - started) * 1000, 1),
            },
            sort_keys=True,
        ),
    )
    return model


def get_embedding_model() -> TextEmbedding:
    """Return the shared, lazily loaded embedding model instance."""

    # Double-checked locking prevents duplicate initializations if two
    # background processing tasks start at the same time.
    model = _create_embedding_model.cache_info()
    if model.currsize == 0:
        with _model_init_lock:
            return _create_embedding_model()
    return _create_embedding_model()


def clear_embedding_model_cache() -> None:
    """Drop the cached model (useful in tests or after configuration reload)."""

    with _model_init_lock:
        _create_embedding_model.cache_clear()


def _to_normalized_vector(embedding) -> list[float]:
    """Validate dimensions and return a consistently L2-normalized vector."""

    vector = np.asarray(embedding, dtype=np.float32)

    if vector.ndim != 1 or vector.shape[0] != EMBEDDING_DIMENSION:
        raise ValueError(
            f"Expected a {EMBEDDING_DIMENSION}-dimensional embedding, "
            f"received shape {vector.shape}."
        )

    if not np.all(np.isfinite(vector)):
        raise ValueError("Embedding contains non-finite values.")

    norm = float(np.linalg.norm(vector))
    if norm == 0.0:
        raise ValueError("Embedding vector has zero norm.")

    # fastembed already normalizes the BGE model; only renormalize when the
    # returned vector drifted from unit length.
    if abs(norm - 1.0) > 1e-4:
        vector = vector / norm

    return vector.tolist()


def embed_documents(texts: list[str]) -> list[list[float]]:
    """
    Convert multiple text chunks into normalized 768-dim embedding vectors.
    """

    if not texts:
        raise ValueError("No text provided for embedding.")

    model = get_embedding_model()

    embeddings = model.embed(texts, batch_size=EMBED_BATCH_SIZE)

    return [_to_normalized_vector(embedding) for embedding in embeddings]


def embed_query(query: str) -> list[float]:
    """
    Convert a user query into a normalized 768-dim embedding vector.
    """

    if not query.strip():
        raise ValueError("Query cannot be empty.")

    model = get_embedding_model()

    embedding = next(iter(model.query_embed(query)))

    return _to_normalized_vector(embedding)
