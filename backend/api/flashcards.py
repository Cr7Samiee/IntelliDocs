import asyncio
import threading
from contextlib import suppress
from datetime import datetime, timezone
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from services.clerk_auth import get_current_user
from services.model_preferences import get_user_default_model
from services.supabase_client import supabase

from rag.flashcard_generator import (
    FlashcardGenerationCancelled,
    generate_flashcards,
)
from rag.models import (
    InvalidModelError,
    ModelError,
    validate_model_id,
)


router = APIRouter(prefix="/flashcards", tags=["Flashcards"])


# ==============================
# REQUEST MODELS
# ==============================

class GenerateFlashcardsRequest(BaseModel):
    document_id: UUID
    count: int = Field(default=10, ge=1, le=30)
    model_id: str | None = Field(default=None, max_length=100)


class ReviewFlashcardRequest(BaseModel):
    review_status: Literal["again", "good", "easy"]


# ==============================
# OWNERSHIP HELPERS
# ==============================

def _single_row_data(response):
    """Return data from a maybe_single response, tolerating a None result."""
    if response is None:
        return None

    return getattr(response, "data", None)


def get_owned_deck(deck_id: UUID, user_id: str) -> dict:
    response = (
        supabase.table("flashcard_decks")
        .select("*")
        .eq("id", str(deck_id))
        .eq("user_id", user_id)
        .maybe_single()
        .execute()
    )

    deck = _single_row_data(response)

    if not deck:
        raise HTTPException(
            status_code=404,
            detail="Flashcard deck not found.",
        )

    return deck


# ==============================
# LIST DECKS
# ==============================

@router.get("")
def list_flashcard_decks(
    document_id: UUID | None = None,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        query = (
            supabase.table("flashcard_decks")
            .select("*")
            .eq("user_id", clerk_user_id)
        )

        if document_id:
            query = query.eq("document_id", str(document_id))

        response = query.order("updated_at", desc=True).execute()
        decks = response.data or []

        card_counts: dict[str, int] = {}

        if decks:
            deck_ids = [str(deck["id"]) for deck in decks]

            cards_response = (
                supabase.table("flashcards")
                .select("deck_id")
                .eq("user_id", clerk_user_id)
                .in_("deck_id", deck_ids)
                .execute()
            )

            for card in cards_response.data or []:
                key = str(card.get("deck_id"))
                card_counts[key] = card_counts.get(key, 0) + 1

        for deck in decks:
            deck["card_count"] = card_counts.get(str(deck["id"]), 0)

        return {
            "success": True,
            "total": len(decks),
            "decks": decks,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Flashcard deck retrieval error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve flashcard decks.",
        )


# ==============================
# GENERATE FLASHCARDS
# ==============================

@router.post("/generate")
async def generate_flashcard_deck(
    request: GenerateFlashcardsRequest,
    http_request: Request,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]
    document_id = str(request.document_id)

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

        document = _single_row_data(document_response)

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
                detail="No document content is available for flashcards.",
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
                generate_flashcards,
                chunks=chunks,
                count=request.count,
                model_id=model_id,
                cancel_check=cancel_event.is_set,
            )
        except FlashcardGenerationCancelled:
            raise HTTPException(
                status_code=499,
                detail="Flashcard generation cancelled.",
            )
        finally:
            disconnect_watcher.cancel()
            with suppress(asyncio.CancelledError):
                await disconnect_watcher

        if cancel_event.is_set():
            raise HTTPException(
                status_code=499,
                detail="Flashcard generation cancelled.",
            )

        generated_cards = result.get("cards") or []

        if not generated_cards:
            raise HTTPException(
                status_code=500,
                detail="No flashcards were generated.",
            )

        filename = (document.get("filename") or "").strip()
        title = (
            f"Flashcards: {filename}"[:200]
            if filename
            else "Flashcards"
        )

        deck_id = None

        # Persist deck and cards. If card persistence fails, remove the
        # newly created deck and any partially inserted cards.
        try:
            deck_response = (
                supabase.table("flashcard_decks")
                .insert({
                    "user_id": clerk_user_id,
                    "document_id": document_id,
                    "title": title,
                    "model_id": model_id,
                    "created_at": datetime.now(timezone.utc).isoformat(),
                    "updated_at": datetime.now(timezone.utc).isoformat(),
                })
                .execute()
            )

            if not deck_response.data:
                raise RuntimeError("Flashcard deck was not created.")

            deck = deck_response.data[0]
            deck_id = deck["id"]

            card_rows = [
                {
                    "deck_id": deck_id,
                    "user_id": clerk_user_id,
                    "front": card["front"],
                    "back": card["back"],
                    "explanation": card["explanation"],
                    "evidence": card["evidence"],
                    "source_chunk_index": card["source_chunk_index"],
                    "position": card.get("position", position),
                    "review_status": "new",
                }
                for position, card in enumerate(generated_cards)
            ]

            cards_response = (
                supabase.table("flashcards")
                .insert(card_rows)
                .execute()
            )

            cards = cards_response.data or []

            if len(cards) != len(card_rows):
                raise RuntimeError(
                    "Not all generated flashcards were persisted."
                )

        except Exception as error:
            print("Flashcard persistence error:", repr(error))

            if deck_id is not None:
                try:
                    (
                        supabase.table("flashcards")
                        .delete()
                        .eq("deck_id", deck_id)
                        .eq("user_id", clerk_user_id)
                        .execute()
                    )
                    (
                        supabase.table("flashcard_decks")
                        .delete()
                        .eq("id", deck_id)
                        .eq("user_id", clerk_user_id)
                        .execute()
                    )
                except Exception as cleanup_error:
                    print(
                        "Flashcard cleanup error:",
                        repr(cleanup_error),
                    )

            raise HTTPException(
                status_code=500,
                detail="Unable to save generated flashcards.",
            )

        message = (
            f"Generated {len(cards)} of {request.count} requested "
            "flashcards from the available source content."
            if len(cards) < request.count
            else "Flashcards generated successfully."
        )

        return {
            "success": True,
            "message": message,
            "deck": deck,
            "cards": cards,
        }

    except HTTPException:
        raise

    except ModelError as error:
        print("Flashcard generation error:", repr(error))
        raise HTTPException(
            status_code=503,
            detail="Flashcard generation failed. Please try again.",
        )

    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Invalid flashcard generation request.",
        )

    except Exception as error:
        print("Flashcard generation error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to generate flashcards.",
        )


# ==============================
# GET ONE DECK WITH CARDS
# ==============================

@router.get("/{deck_id}")
def get_flashcard_deck(
    deck_id: UUID,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        deck = get_owned_deck(deck_id, clerk_user_id)

        cards_response = (
            supabase.table("flashcards")
            .select("*")
            .eq("deck_id", str(deck_id))
            .eq("user_id", clerk_user_id)
            .order("position")
            .execute()
        )

        cards = cards_response.data or []

        return {
            "success": True,
            "deck": deck,
            "total": len(cards),
            "cards": cards,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Flashcard deck retrieval error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve flashcard deck.",
        )


# ==============================
# REVIEW A FLASHCARD
# ==============================

@router.patch("/cards/{card_id}/review")
def review_flashcard(
    card_id: UUID,
    request: ReviewFlashcardRequest,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        response = (
            supabase.table("flashcards")
            .update({
                "review_status": request.review_status,
                "reviewed_at": datetime.now(timezone.utc).isoformat(),
            })
            .eq("id", str(card_id))
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Flashcard not found.",
            )

        return {
            "success": True,
            "card": response.data[0],
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Flashcard review error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to update flashcard review status.",
        )


# ==============================
# DELETE A DECK
# ==============================

@router.delete("/{deck_id}")
def delete_flashcard_deck(
    deck_id: UUID,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        get_owned_deck(deck_id, clerk_user_id)

        # Delete associated flashcards first, scoped to the owner.
        (
            supabase.table("flashcards")
            .delete()
            .eq("deck_id", str(deck_id))
            .eq("user_id", clerk_user_id)
            .execute()
        )

        deck_response = (
            supabase.table("flashcard_decks")
            .delete()
            .eq("id", str(deck_id))
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not deck_response.data:
            raise HTTPException(
                status_code=404,
                detail="Flashcard deck not found.",
            )

        return {
            "success": True,
            "message": "Flashcard deck deleted successfully.",
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Flashcard deck deletion error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to delete flashcard deck.",
        )
