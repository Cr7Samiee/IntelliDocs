from dataclasses import dataclass


DEFAULT_MODEL_ID = "llama3.1:8b"


class ModelError(Exception):
    """Base error for model selection and availability problems."""


class InvalidModelError(ModelError):
    """Raised when a model ID is not in the approved registry."""


class ModelNotInstalledError(ModelError):
    """Raised when an approved model is not installed in local Ollama."""


class OllamaUnavailableError(ModelError):
    """Raised when the local Ollama server cannot be reached."""


class ModelGenerationError(ModelError):
    """Raised when the selected model fails to generate an answer."""


@dataclass(frozen=True)
class ModelDefinition:
    id: str
    display_name: str
    description: str
    is_default: bool = False


MODEL_REGISTRY: tuple[ModelDefinition, ...] = (
    ModelDefinition(
        id="llama3.1:8b",
        display_name="Llama 3.1 8B",
        description=(
            "General-purpose local Ollama model configured as the "
            "default IntelliDocs assistant model."
        ),
        is_default=True,
    ),
    ModelDefinition(
        id="qwen3:4b",
        display_name="Qwen3 4B",
        description=(
            "Local Ollama Qwen3 4B model available as an alternative "
            "for AI Chat and document questions."
        ),
    ),
)

MODELS_BY_ID = {
    definition.id: definition
    for definition in MODEL_REGISTRY
}


def validate_model_id(model_id) -> str:
    """Return the approved model ID or raise InvalidModelError."""
    if not isinstance(model_id, str) or model_id not in MODELS_BY_ID:
        raise InvalidModelError(
            "Invalid AI model selection. Please choose a supported model."
        )
    return model_id


def get_model_definition(model_id) -> ModelDefinition:
    return MODELS_BY_ID[validate_model_id(model_id)]


def list_model_definitions() -> list[ModelDefinition]:
    return list(MODEL_REGISTRY)
