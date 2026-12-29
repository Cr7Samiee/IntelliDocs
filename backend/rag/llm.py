import os
from functools import lru_cache

import httpx
from langchain_ollama import ChatOllama

from rag.models import (
    DEFAULT_MODEL_ID,
    ModelNotInstalledError,
    OllamaUnavailableError,
    validate_model_id,
)


MODEL_NAME = DEFAULT_MODEL_ID

OLLAMA_BASE_URL = os.getenv(
    "OLLAMA_BASE_URL",
    "http://localhost:11434",
).rstrip("/")

OLLAMA_REQUEST_TIMEOUT = float(
    os.getenv("OLLAMA_REQUEST_TIMEOUT", "3.0")
)

# Explicit context window so long prompts are not silently truncated.
OLLAMA_NUM_CTX = int(os.getenv("OLLAMA_NUM_CTX", "8192"))


def list_installed_models() -> set[str]:
    """
    Return the model identifiers currently installed in local Ollama.

    Raises OllamaUnavailableError when the Ollama server cannot be reached.
    """
    try:
        response = httpx.get(
            f"{OLLAMA_BASE_URL}/api/tags",
            timeout=OLLAMA_REQUEST_TIMEOUT,
        )
        response.raise_for_status()
        payload = response.json()
    except Exception as error:
        raise OllamaUnavailableError(
            "Ollama server is unavailable. Make sure Ollama is running "
            "locally and try again."
        ) from error

    if not isinstance(payload, dict):
        raise OllamaUnavailableError(
            "Ollama returned an unexpected response."
        )

    installed = set()

    for item in payload.get("models") or []:
        if not isinstance(item, dict):
            continue

        for key in ("name", "model"):
            value = item.get(key)

            if isinstance(value, str) and value:
                installed.add(value)

    return installed


def is_model_installed(model_id: str) -> bool:
    """Check whether an approved model is installed in local Ollama."""
    validated_model_id = validate_model_id(model_id)
    return validated_model_id in list_installed_models()


def ensure_model_available(model_id: str) -> str:
    """
    Validate the model ID and ensure it is installed in local Ollama.

    Raises:
        InvalidModelError: model is not in the approved registry.
        OllamaUnavailableError: Ollama server cannot be reached.
        ModelNotInstalledError: model is not installed locally.
    """
    validated_model_id = validate_model_id(model_id)
    installed_models = list_installed_models()

    if validated_model_id not in installed_models:
        raise ModelNotInstalledError(
            f"The selected model ({validated_model_id}) is not installed "
            "in Ollama. Install it locally or choose an installed model."
        )

    return validated_model_id


@lru_cache(maxsize=None)
def _build_llm(model_id: str) -> ChatOllama:
    ensure_model_available(model_id)

    return ChatOllama(
        model=model_id,
        temperature=0,
        num_ctx=OLLAMA_NUM_CTX,
        base_url=OLLAMA_BASE_URL,
    )


def get_llm(model_id: str = DEFAULT_MODEL_ID) -> ChatOllama:
    """
    Initialize and return a cached local Ollama LLM for an approved model.

    Model instances are reused across requests for the same model so
    repeated chat calls do not reinitialize the client unnecessarily.
    """
    validated_model_id = validate_model_id(model_id)
    return _build_llm(validated_model_id)


def clear_llm_cache() -> None:
    """Clear cached model clients (useful for tests/configuration reloads)."""
    _build_llm.cache_clear()
