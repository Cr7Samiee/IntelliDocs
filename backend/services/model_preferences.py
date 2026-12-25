from rag.models import (
    DEFAULT_MODEL_ID,
    InvalidModelError,
    validate_model_id,
)
from services.supabase_client import supabase


class PreferenceStorageError(Exception):
    """Raised when a user's model preference cannot be stored."""


def get_user_default_model(user_id: str) -> str:
    """
    Return the user's saved default model, falling back to Llama 3.1 8B
    when no valid preference exists.

    Reads only the authenticated user's own row.
    """
    if not user_id:
        return DEFAULT_MODEL_ID

    try:
        response = (
            supabase
            .table("users")
            .select("ai_model_preference")
            .eq("id", user_id)
            .maybe_single()
            .execute()
        )
    except Exception as error:
        # Keep chat/UI usable if the preference column has not been
        # migrated yet or the read temporarily fails.
        print("Model preference read error:", repr(error))
        return DEFAULT_MODEL_ID

    data = getattr(response, "data", None)

    if not data or not isinstance(data, dict):
        return DEFAULT_MODEL_ID

    saved_model = data.get("ai_model_preference")

    try:
        return validate_model_id(saved_model)
    except InvalidModelError:
        return DEFAULT_MODEL_ID


def set_user_default_model(user_id: str, model_id: str) -> str:
    """
    Persist a validated default model for the authenticated user only.

    Updates just the ai_model_preference column so unrelated user fields
    are never overwritten.
    """
    validated_model_id = validate_model_id(model_id)

    if not user_id:
        raise PreferenceStorageError(
            "Unable to identify the authenticated user."
        )

    try:
        response = (
            supabase
            .table("users")
            .update({"ai_model_preference": validated_model_id})
            .eq("id", user_id)
            .execute()
        )
    except Exception as error:
        print("Model preference update error:", repr(error))
        raise PreferenceStorageError(
            "Unable to save model preference."
        ) from error

    if not getattr(response, "data", None):
        raise PreferenceStorageError(
            "User profile not found. Please refresh and try again."
        )

    return validated_model_id
