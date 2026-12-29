from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from rag.llm import (
    ensure_model_available,
    list_installed_models,
)
from rag.models import (
    DEFAULT_MODEL_ID,
    InvalidModelError,
    ModelNotInstalledError,
    OllamaUnavailableError,
    list_model_definitions,
    validate_model_id,
)
from services.clerk_auth import get_current_user
from services.model_preferences import (
    PreferenceStorageError,
    get_user_default_model,
    set_user_default_model,
)


router = APIRouter(
    prefix="/ai",
    tags=["AI Models"],
)


class ModelPreferenceRequest(BaseModel):
    default_model: str = Field(min_length=1, max_length=100)


def _build_models_payload(user_default_model: str) -> dict:
    ollama_available = True
    ollama_error = None
    installed_models = set()

    try:
        installed_models = list_installed_models()
    except OllamaUnavailableError as error:
        ollama_available = False
        ollama_error = str(error)

    models = []

    for definition in list_model_definitions():
        installed = bool(
            ollama_available and definition.id in installed_models
        )

        models.append({
            "id": definition.id,
            "display_name": definition.display_name,
            "description": definition.description,
            "installed": installed,
            "is_default": definition.id == DEFAULT_MODEL_ID,
            "is_user_default": definition.id == user_default_model,
        })

    return {
        "success": True,
        "default_model": DEFAULT_MODEL_ID,
        "user_default_model": user_default_model,
        "ollama_available": ollama_available,
        "ollama_error": ollama_error,
        "models": models,
    }


@router.get("/models")
def get_ai_models(
    current_user: dict = Depends(get_current_user),
):
    """Return approved models, local Ollama availability and defaults."""
    user_id = current_user["clerk_user_id"]
    user_default_model = get_user_default_model(user_id)

    return _build_models_payload(user_default_model)


@router.put("/preferences")
def update_ai_preferences(
    request: ModelPreferenceRequest,
    current_user: dict = Depends(get_current_user),
):
    """Save the authenticated user's default model preference."""
    user_id = current_user["clerk_user_id"]

    try:
        model_id = validate_model_id(request.default_model)
    except InvalidModelError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    try:
        ensure_model_available(model_id)
    except OllamaUnavailableError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        )
    except ModelNotInstalledError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )
    except InvalidModelError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )

    try:
        saved_model = set_user_default_model(user_id, model_id)
    except InvalidModelError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error),
        )
    except PreferenceStorageError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error),
        )

    payload = _build_models_payload(saved_model)

    return {
        "message": "AI model preference saved.",
        **payload,
    }
