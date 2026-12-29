import threading
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from services.clerk_auth import get_current_user
from services.supabase_client import supabase
from services.model_preferences import get_user_default_model
from rag.llm import ensure_model_available
from rag.models import (
    InvalidModelError,
    ModelGenerationError,
    ModelNotInstalledError,
    OllamaUnavailableError,
    validate_model_id,
)
from rag.pipeline import ask_question


router = APIRouter(
    prefix="/chat",
    tags=["AI Chat"]
)

_cancel_lock = threading.Lock()
_cancel_events = {}


def register_cancel_event(
    user_id: str,
    request_id: str | None,
    conversation_id: UUID | str | None = None,
):
    if not request_id:
        return None

    event = threading.Event()
    with _cancel_lock:
        _cancel_events[(user_id, request_id)] = {
            "event": event,
            "conversation_id": str(conversation_id) if conversation_id else None,
        }
    return event


def clear_cancel_event(
    user_id: str,
    request_id: str | None,
):
    if not request_id:
        return

    with _cancel_lock:
        _cancel_events.pop((user_id, request_id), None)


def cancel_conversation_requests(
    user_id: str,
    conversation_id: UUID | str,
):
    target_id = str(conversation_id)
    with _cancel_lock:
        for (req_user_id, _), entry in _cancel_events.items():
            if req_user_id == user_id and entry.get("conversation_id") == target_id:
                entry["event"].set()


# ==============================
# REQUEST MODELS
# ==============================

class CreateConversationRequest(BaseModel):
    title: str = Field(
        default="New Conversation",
        min_length=1,
        max_length=120
    )


class SendMessageRequest(BaseModel):
    question: str = Field(
        min_length=1,
        max_length=10000
    )

    document_id: UUID | None = None

    match_count: int = Field(
        default=5,
        ge=1,
        le=50
    )

    request_id: str | None = Field(
        default=None,
        max_length=100
    )

    model: str | None = Field(
        default=None,
        max_length=100
    )


class UpdateConversationRequest(BaseModel):
    title: str | None = Field(
        default=None,
        min_length=1,
        max_length=120
    )

    pinned: bool | None = None


# ==============================
# OWNERSHIP VERIFICATION
# ==============================

def conversation_exists(
    conversation_id: UUID,
    user_id: str
) -> bool:
    response = (
        supabase
        .table("chat_conversations")
        .select("id")
        .eq("id", str(conversation_id))
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )
    return bool(response.data)


def get_owned_conversation(
    conversation_id: UUID,
    user_id: str
):
    response = (
        supabase
        .table("chat_conversations")
        .select("*")
        .eq("id", str(conversation_id))
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )

    if not response.data:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found."
        )

    return response.data


def verify_document_ownership(
    document_id: UUID,
    user_id: str
):
    response = (
        supabase
        .table("documents")
        .select("id")
        .eq("id", str(document_id))
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )

    if not response.data:
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )


# ==============================
# CREATE CONVERSATION
# ==============================

@router.post("/conversations")
def create_conversation(
    request: CreateConversationRequest,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    title = request.title.strip()

    if not title:
        raise HTTPException(
            status_code=400,
            detail="Conversation title cannot be empty."
        )

    response = (
        supabase
        .table("chat_conversations")
        .insert({
            "user_id": user_id,
            "title": title
        })
        .execute()
    )

    return {
        "success": True,
        "conversation": response.data[0]
    }


# ==============================
# LIST CONVERSATIONS
# ==============================

@router.get("/conversations")
def list_conversations(
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    response = (
        supabase
        .table("chat_conversations")
        .select("*")
        .eq("user_id", user_id)
        .order("updated_at", desc=True)
        .execute()
    )

    return {
        "success": True,
        "conversations": response.data
    }


# ==============================
# GET CONVERSATION MESSAGES
# ==============================

@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: UUID,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    messages_response = (
        supabase
        .table("chat_messages")
        .select("*")
        .eq("conversation_id", str(conversation_id))
        .order("created_at")
        .execute()
    )

    return {
        "success": True,
        "conversation": conversation,
        "messages": messages_response.data
    }


@router.post("/requests/{request_id}/cancel")
def cancel_generation(
    request_id: str,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    with _cancel_lock:
        entry = _cancel_events.get((user_id, request_id))
        event = entry["event"] if entry else None

    if event is None:
        return {
            "success": False,
            "cancelled": False
        }

    event.set()

    return {
        "success": True,
        "cancelled": True
    }


# ==============================
# SEND MESSAGE AND GENERATE ANSWER
# ==============================

@router.post("/conversations/{conversation_id}/messages")
def send_message(
    conversation_id: UUID,
    request: SendMessageRequest,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    question = request.question.strip()

    if not question:
        raise HTTPException(
            status_code=400,
            detail="Question cannot be empty."
        )

    conversation = get_owned_conversation(
        conversation_id,
        user_id
    )

    # Verify selected document belongs to this user.
    if request.document_id:
        verify_document_ownership(
            request.document_id,
            user_id
        )

    # Validate the selected model against the approved registry, or
    # fall back to the user's saved default / Llama 3.1 8B.
    try:
        if request.model is not None:
            model_id = validate_model_id(request.model)
        else:
            model_id = get_user_default_model(user_id)

        ensure_model_available(model_id)
    except InvalidModelError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )
    except OllamaUnavailableError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error)
        )
    except ModelNotInstalledError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    cancel_event = register_cancel_event(
        user_id,
        request.request_id,
        conversation_id=conversation_id,
    )

    try:
        if cancel_event and cancel_event.is_set():
            return {
                "success": False,
                "cancelled": True
            }

        # Run existing RAG pipeline before saving the message.
        # This keeps failed attempts retryable without duplicating the question.
        result = ask_question(
            question=question,
            user_id=user_id,
            document_id=(
                str(request.document_id)
                if request.document_id
                else None
            ),
            match_count=request.match_count,
            model_id=model_id,
        )

        # If the user cancelled while the model was thinking, discard the
        # generated result instead of saving the prompt or answer.
        if cancel_event and cancel_event.is_set():
            return {
                "success": False,
                "cancelled": True
            }

        # Guard against the conversation being deleted (e.g. via cancel or
        # sidebar delete) while generation was in progress.
        if not conversation_exists(conversation_id, user_id):
            return {
                "success": False,
                "cancelled": True
            }

        answer = result["answer"]

        # Keep only citation information.
        sources = [
            {
                "document_id": str(source["document_id"]),
                "chunk_index": source["chunk_index"],
                "similarity": float(source["similarity"]),
                "content": source["content"]
            }
            for source in result.get("sources", [])
        ]

        # Save user question.
        user_message_response = (
            supabase
            .table("chat_messages")
            .insert({
                "conversation_id": str(conversation_id),
                "role": "user",
                "content": question
            })
            .execute()
        )

        # Save assistant response.
        assistant_message_response = (
            supabase
            .table("chat_messages")
            .insert({
                "conversation_id": str(conversation_id),
                "role": "assistant",
                "content": answer,
                "sources": sources,
                "model": model_id
            })
            .execute()
        )

        # Update conversation timestamp and initial title.
        update_data = {
            "updated_at": datetime.now(timezone.utc).isoformat()
        }

        if conversation["title"] == "New Conversation":
            update_data["title"] = question[:60]

        supabase.table("chat_conversations") \
            .update(update_data) \
            .eq("id", str(conversation_id)) \
            .eq("user_id", user_id) \
            .execute()

        return {
            "success": True,
            "user_message": user_message_response.data[0],
            "assistant_message": assistant_message_response.data[0]
        }

    except HTTPException:
        raise

    except InvalidModelError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except ModelNotInstalledError as error:
        raise HTTPException(
            status_code=400,
            detail=str(error)
        )

    except OllamaUnavailableError as error:
        raise HTTPException(
            status_code=503,
            detail=str(error)
        )

    except ModelGenerationError as error:
        print("AI chat generation error:", repr(error))
        raise HTTPException(
            status_code=502,
            detail=str(error)
        )

    except Exception as error:
        error_repr = repr(error)
        if "23503" in error_repr and "chat_messages_conversation_id_fkey" in error_repr:
            if (cancel_event and cancel_event.is_set()) or not conversation_exists(
                conversation_id, user_id
            ):
                return {
                    "success": False,
                    "cancelled": True
                }

        print("AI chat generation error:", error_repr)

        raise HTTPException(
            status_code=500,
            detail="Unable to generate an AI response."
        )
    finally:
        clear_cancel_event(
            user_id,
            request.request_id
        )


# ==============================
# UPDATE CONVERSATION
# ==============================

@router.patch("/conversations/{conversation_id}")
def update_conversation(
    conversation_id: UUID,
    request: UpdateConversationRequest,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    get_owned_conversation(
        conversation_id,
        user_id
    )

    update_data = request.model_dump(exclude_unset=True)

    if not update_data:
        raise HTTPException(
            status_code=400,
            detail="No update fields provided."
        )

    if "title" in update_data:
        update_data["title"] = update_data["title"].strip()

        if not update_data["title"]:
            raise HTTPException(
                status_code=400,
                detail="Conversation title cannot be empty."
            )

    update_data["updated_at"] = datetime.now(
        timezone.utc
    ).isoformat()

    response = (
        supabase
        .table("chat_conversations")
        .update(update_data)
        .eq("id", str(conversation_id))
        .eq("user_id", user_id)
        .execute()
    )

    return {
        "success": True,
        "conversation": response.data[0]
    }


# ==============================
# DELETE CONVERSATION
# ==============================

@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: UUID,
    current_user: dict = Depends(get_current_user)
):
    user_id = current_user["clerk_user_id"]

    get_owned_conversation(
        conversation_id,
        user_id
    )

    cancel_conversation_requests(user_id, conversation_id)

    response = (
        supabase
        .table("chat_conversations")
        .delete()
        .eq("id", str(conversation_id))
        .eq("user_id", user_id)
        .execute()
    )

    return {
        "success": True,
        "message": "Conversation deleted successfully."
    }