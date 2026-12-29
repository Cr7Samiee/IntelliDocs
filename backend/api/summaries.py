import asyncio
import threading
import traceback
from contextlib import suppress
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field

from services.clerk_auth import get_current_user
from services.supabase_client import supabase
from services.model_preferences import get_user_default_model

from rag.summary_generator import (
    generate_document_summary,
    SUPPORTED_FORMATS,
    SummaryGenerationCancelled,
)
from rag.models import (
    DEFAULT_MODEL_ID,
    ModelError,
    InvalidModelError,
    validate_model_id,
)


router = APIRouter(prefix="/summaries", tags=["Summaries"])


# ==============================
# REQUEST MODELS
# ==============================

class GenerateSummaryRequest(BaseModel):
    document_id: UUID
    format: str = Field(default="executive")
    model_id: str | None = None


# ==============================
# GET USER SUMMARIES
# ==============================

@router.get("")
def get_summaries(
    document_id: UUID | None = None,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        query = (
            supabase.table("document_summaries")
            .select("*")
            .eq("user_id", clerk_user_id)
        )

        if document_id:
            query = query.eq("document_id", str(document_id))

        response = query.order("updated_at", desc=True).execute()

        summaries = response.data or []

        return {
            "success": True,
            "total": len(summaries),
            "summaries": summaries,
        }

    except Exception as error:
        print("Summary retrieval error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve summaries.",
        )


# ==============================
# GENERATE SUMMARY
# ==============================

@router.post("/generate")
async def create_summary(
    request: GenerateSummaryRequest,
    http_request: Request,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]
    document_id = str(request.document_id)

    # Validate summary format.
    if request.format not in SUPPORTED_FORMATS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported summary format.",
        )

    # Validate the selected AI model.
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

        # Retrieve ALL chunks in their original order.
        chunks_response = (
            supabase.table("document_chunks")
            .select("chunk_index, content")
            .eq("document_id", document_id)
            .order("chunk_index")
            .execute()
        )

        chunk_rows = chunks_response.data or []

        chunks = [
            row["content"]
            for row in chunk_rows
            if row.get("content")
        ]

        if not chunks:
            raise HTTPException(
                status_code=400,
                detail="No document content is available to summarize.",
            )

        # Generate the summary in a worker thread while watching for a
        # client disconnect so cancelled work stops between model calls
        # and is never persisted.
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
                generate_document_summary,
                chunks=chunks,
                summary_format=request.format,
                model_id=model_id,
                cancel_check=cancel_event.is_set,
            )
        except SummaryGenerationCancelled:
            raise HTTPException(
                status_code=499,
                detail="Summary generation cancelled.",
            )
        finally:
            disconnect_watcher.cancel()
            with suppress(asyncio.CancelledError):
                await disconnect_watcher

        if cancel_event.is_set():
            raise HTTPException(
                status_code=499,
                detail="Summary generation cancelled.",
            )

        # Store the generated summary.
        summary_data = {
            "user_id": clerk_user_id,
            "document_id": document_id,
            "format": request.format,
            "content": result,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }

        saved_response = (
            supabase.table("document_summaries")
            .upsert(
                summary_data,
                on_conflict="user_id,document_id,format",
            )
            .execute()
        )

        saved_summary = (
            saved_response.data[0]
            if saved_response.data
            else summary_data
        )

        return {
            "success": True,
            "message": "Summary generated successfully.",
            "document": {
                "id": document_id,
                "filename": document["filename"],
            },
            "summary": saved_summary,
        }

    except HTTPException:
        raise

    except ModelError as error:
        print("Summary model error:", repr(error), "cause:", repr(error.__cause__))
        traceback.print_exc()
        raise HTTPException(
            status_code=503,
            detail=str(error),
        )

    except Exception as error:
        print("Summary generation error:", repr(error))
        traceback.print_exc()
        raise HTTPException(
            status_code=500,
            detail="Unable to generate document summary.",
        )


# ==============================
# GET ONE SUMMARY
# ==============================

@router.get("/{summary_id}")
def get_summary(
    summary_id: UUID,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        response = (
            supabase.table("document_summaries")
            .select("*")
            .eq("id", str(summary_id))
            .eq("user_id", clerk_user_id)
            .maybe_single()
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Summary not found.",
            )

        return {
            "success": True,
            "summary": response.data,
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Summary retrieval error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve summary.",
        )


# ==============================
# DELETE SUMMARY
# ==============================

@router.delete("/{summary_id}")
def delete_summary(
    summary_id: UUID,
    current_user: dict = Depends(get_current_user),
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        response = (
            supabase.table("document_summaries")
            .delete()
            .eq("id", str(summary_id))
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Summary not found.",
            )

        return {
            "success": True,
            "message": "Summary deleted successfully.",
        }

    except HTTPException:
        raise

    except Exception as error:
        print("Summary deletion error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to delete summary.",
        )