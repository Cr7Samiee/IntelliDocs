import asyncio
import threading
from contextlib import suppress
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from services.clerk_auth import get_current_user
from services.model_preferences import get_user_default_model
from services.supabase_client import supabase

from rag.quiz_generator import (
    QuizGenerationCancelled,
    generate_quiz,
)
from rag.models import (
    InvalidModelError,
    ModelError,
    validate_model_id,
)


router = APIRouter(prefix="/quizzes", tags=["Quizzes"])


# ==============================
# REQUEST MODELS
# ==============================

class GenerateQuizRequest(BaseModel):
    document_id: UUID
    count: int = Field(default=5, ge=1, le=20)
    difficulty: str = Field(default="all", max_length=20)
    model_id: str | None = Field(default=None, max_length=100)


# ==============================
# GENERATE QUIZ
# ==============================

@router.post("/generate")
async def generate_quiz_deck(
    request: GenerateQuizRequest,
    http_request: Request,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]
    document_id = str(request.document_id)

    # Validate difficulty.
    if request.difficulty not in {"all", "easy", "medium", "hard"}:
        raise HTTPException(
            status_code=400,
            detail="Unsupported difficulty level.",
        )

    # Validate the requested model against the approved allowlist,
    # falling back to the user's saved default when omitted.
    try:
        model_id = validate_model_id(
            request.model_id or get_user_default_model(clerk_user_id)
        )
    except InvalidModelError:
        raise HTTPException(
            status_code=400,
            detail="Invalid AI model selected.",
        )

    try:
        # Verify document ownership.
        document_response = (
            supabase.table("documents")
            .select("id, filename, status")
            .eq("id", document_id)
            .eq("user_id", clerk_user_id)
            .maybe_single()
            .execute()
        )

        document = document_response.data

        if not document:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        if document["status"] != "processed":
            raise HTTPException(
                status_code=400,
                detail="Document has not been processed yet.",
            )

        # Retrieve document chunks preserving original chunk indexes.
        chunks_response = (
            supabase.table("document_chunks")
            .select("chunk_index, content")
            .eq("document_id", document_id)
            .order("chunk_index")
            .execute()
        )

        chunks = chunks_response.data or []

        if not any(chunk.get("content") for chunk in chunks):
            raise HTTPException(
                status_code=400,
                detail="No document content is available for quiz.",
            )

        # Generate in a worker thread while watching for a client
        # disconnect so cancelled work is never persisted.
        cancel_event = threading.Event()

        async def watch_disconnect():
            while not cancel_event.is_set():
                if await http_request.is_disconnected():
                    cancel_event.set()
                    return
                await asyncio.sleep(0.5)

        disconnect_watcher = asyncio.create_task(watch_disconnect())

        try:
            result = await asyncio.to_thread(
                generate_quiz,
                chunks=chunks,
                count=request.count,
                difficulty=request.difficulty,
                model_id=model_id,
                cancel_check=cancel_event.is_set,
            )
        except QuizGenerationCancelled:
            raise HTTPException(
                status_code=499,
                detail="Quiz generation cancelled.",
            )
        finally:
            disconnect_watcher.cancel()
            with suppress(asyncio.CancelledError):
                await disconnect_watcher

        if cancel_event.is_set():
            raise HTTPException(
                status_code=499,
                detail="Quiz generation cancelled.",
            )

        generated_questions = result.get("questions") or []

        if not generated_questions:
            raise HTTPException(
                status_code=500,
                detail="No quiz questions were generated.",
            )

        filename = (document.get("filename") or "").strip()
        title = (
            f"Quiz: {filename}"[:200]
            if filename
            else "Quiz"
        )

        return {
            "success": True,
            "message": "Quiz generated successfully.",
            "quiz": {
                "title": title,
                "document_id": document_id,
                "document_name": document.get("filename"),
                "difficulty": request.difficulty,
                "model": result.get("model"),
                "count": len(generated_questions),
            },
            "questions": generated_questions,
        }

    except HTTPException:
        raise

    except ModelError as error:
        print("Quiz generation error:", repr(error))
        raise HTTPException(
            status_code=503,
            detail="Quiz generation failed. Please try again.",
        )

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid quiz generation request.",
        )

    except Exception as error:
        print("Quiz generation error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to generate quiz.",
        )
