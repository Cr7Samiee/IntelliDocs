import logging
import re
import tempfile
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    HTTPException,
    UploadFile,
    File,
)
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from services.clerk_auth import get_current_user
from services.supabase_client import supabase
from services.notifications import create_notification
from services.storage_usage import (
    BUCKET_NAME,
    resolve_document_size,
)

from rag.ingestion import process_document


logger = logging.getLogger(__name__)

router = APIRouter(prefix="/documents", tags=["Documents"])

MAX_FILE_SIZE = 50 * 1024 * 1024

SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".txt", ".md"}


# ==============================
# REQUEST MODELS
# ==============================

class RenameDocumentRequest(BaseModel):
    filename: str = Field(min_length=1, max_length=255)


# ==============================
# GET USER DOCUMENTS
# ==============================

@router.get("")
def get_documents(current_user: dict = Depends(get_current_user)):
    """Retrieve documents belonging to the authenticated user."""

    clerk_user_id = current_user["clerk_user_id"]

    try:
        response = (
            supabase.table("documents")
            .select(
                "id, filename, file_type, status, created_at, "
                "size_bytes, file_path"
            )
            .eq("user_id", clerk_user_id)
            .order("created_at", desc=True)
            .execute()
        )

        rows = response.data or []
        documents = []

        for row in rows:
            size_bytes = resolve_document_size(
                row,
                clerk_user_id,
            )

            documents.append({
                "id": row.get("id"),
                "filename": row.get("filename"),
                "file_type": row.get("file_type"),
                "status": row.get("status"),
                "created_at": row.get("created_at"),
                "size_bytes": size_bytes,
            })

        return {
            "success": True,
            "total": len(documents),
            "documents": documents,
        }

    except Exception:
        logger.exception("document_retrieval_failed")
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve documents.",
        )


# ==============================
# BACKGROUND DOCUMENT PROCESSING
# ==============================

def _document_exists(document_id: str, clerk_user_id: str) -> bool:
    """Return True if the document row still exists for this user."""
    response = (
        supabase.table("documents")
        .select("id")
        .eq("id", document_id)
        .eq("user_id", clerk_user_id)
        .limit(1)
        .execute()
    )
    return bool(response.data)


def _process_uploaded_document(
    document_id: str,
    clerk_user_id: str,
    filename: str,
    extension: str,
    file_bytes: bytes,
):
    """Extract, chunk, embed and index an uploaded file in the background."""

    try:
        if not _document_exists(document_id, clerk_user_id):
            return

        with tempfile.NamedTemporaryFile(
            suffix=extension,
            delete=True,
        ) as temporary_file:

            temporary_file.write(file_bytes)
            temporary_file.flush()

            result = process_document(
                file_path=temporary_file.name,
                document_id=document_id,
                before_store=lambda: _document_exists(
                    document_id,
                    clerk_user_id,
                ),
            )

        if result is None:
            return

        supabase.table("documents").update({
            "status": "processed",
        }).eq("id", document_id).eq(
            "user_id", clerk_user_id
        ).execute()

        try:
            create_notification(
                user_id=clerk_user_id,
                title="Document indexed",
                description=f"'{filename}' is ready to query.",
                notification_type="success",
                link=f"/workspace/{document_id}",
            )
        except Exception:
            pass

    except Exception:
        logger.exception(
            "document_processing_failed document_id=%s filename=%s",
            document_id,
            filename,
        )

        try:
            # Remove any partially stored chunks before marking the document
            # as failed, then let the user retry from the document library.
            supabase.table("document_chunks").delete().eq(
                "document_id", document_id
            ).execute()

            supabase.table("documents").update({
                "status": "failed",
            }).eq("id", document_id).eq(
                "user_id", clerk_user_id
            ).execute()

            create_notification(
                user_id=clerk_user_id,
                title="Document processing failed",
                description=f"'{filename}' could not be indexed. Please try again.",
                notification_type="error",
                link="/documents",
            )
        except Exception:
            logger.exception(
                "document_failure_status_update_failed document_id=%s",
                document_id,
            )


def _save_uploaded_document(
    storage_path: str,
    file_bytes: bytes,
    content_type: str,
    document_id: str,
    clerk_user_id: str,
    filename: str,
    extension: str,
):
    """Upload to Storage and create the metadata row without blocking the loop."""

    storage_uploaded = False

    try:
        supabase.storage.from_(BUCKET_NAME).upload(
            storage_path,
            file_bytes,
            {
                "content-type": content_type,
                "upsert": "false",
            },
        )
        storage_uploaded = True

        supabase.table("documents").insert({
            "id": document_id,
            "user_id": clerk_user_id,
            "filename": filename,
            "file_path": storage_path,
            "file_type": extension.lstrip("."),
            "status": "processing",
            "size_bytes": len(file_bytes),
        }).execute()

    except Exception:
        if storage_uploaded:
            try:
                supabase.storage.from_(BUCKET_NAME).remove([
                    storage_path
                ])
            except Exception:
                logger.exception(
                    "upload_rollback_failed storage_path=%s",
                    storage_path,
                )
        raise


# ==============================
# UPLOAD DOCUMENT
# ==============================

@router.post("/upload")
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload and store a document, then process it in the background."""

    clerk_user_id = current_user["clerk_user_id"]

    filename = Path(file.filename or "").name
    extension = Path(filename).suffix.lower()

    if not filename or extension not in SUPPORTED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF, DOCX, PPTX, TXT and MD files are supported.",
        )

    try:
        file_bytes = await file.read(MAX_FILE_SIZE + 1)

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="The uploaded file is empty.",
            )

        if len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail="File size cannot exceed 50 MB.",
            )

        document_id = str(uuid4())

        # Each user's files are stored in a separate folder. Sanitize the
        # storage key so special or non-ASCII characters do not fail upload.
        safe_storage_name = re.sub(r"[^A-Za-z0-9._-]", "_", filename).strip("._")
        if not safe_storage_name:
            safe_storage_name = f"document{extension}"

        storage_path = (
            f"{clerk_user_id}/{document_id}/{safe_storage_name}"
        )

        content_type = (
            file.content_type or "application/octet-stream"
        )

        # Upload original file to private Supabase Storage and create its
        # metadata row. If metadata persistence fails, remove the orphaned
        # storage object so another upload is not blocked. The synchronous
        # Supabase client runs in a worker thread so the event loop stays free.
        await run_in_threadpool(
            _save_uploaded_document,
            storage_path,
            file_bytes,
            content_type,
            document_id,
            clerk_user_id,
            filename,
            extension,
        )

        # Return immediately so the UI can show the document as processing.
        # Extraction, chunking and embedding continue in the background.
        background_tasks.add_task(
            _process_uploaded_document,
            document_id,
            clerk_user_id,
            filename,
            extension,
            file_bytes,
        )

        return {
            "success": True,
            "message": "Document uploaded. Processing started.",
            "document": {
                "id": document_id,
                "filename": filename,
                "file_type": extension.lstrip("."),
                "status": "processing",
                "size_bytes": len(file_bytes),
            },
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception("document_upload_failed filename=%s", filename)

        raise HTTPException(
            status_code=500,
            detail="Unable to upload document.",
        )

    finally:
        await file.close()


# ==============================
# GET DOCUMENT CONTENT
# ==============================

@router.get("/{document_id}/content")
def get_document_content(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return a document's extracted content and a signed original-file URL."""

    clerk_user_id = current_user["clerk_user_id"]

    try:
        document_response = (
            supabase.table("documents")
            .select("id, filename, file_type, status, file_path, created_at")
            .eq("id", document_id)
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not document_response.data:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        document = document_response.data[0]

        chunks_response = (
            supabase.table("document_chunks")
            .select("chunk_index, content")
            .eq("document_id", document_id)
            .order("chunk_index")
            .execute()
        )

        chunks = chunks_response.data or []

        file_url = None
        storage_path = document.get("file_path")

        if (
            storage_path
            and storage_path.startswith(f"{clerk_user_id}/")
        ):
            try:
                signed = supabase.storage.from_(BUCKET_NAME).create_signed_url(
                    storage_path,
                    3600,
                )
                if isinstance(signed, dict):
                    file_url = signed.get("signedURL") or signed.get("signedUrl")
                else:
                    file_url = signed
            except Exception:
                logger.exception(
                    "signed_url_failed document_id=%s",
                    document_id,
                )

        content = "\n\n".join(
            chunk["content"]
            for chunk in chunks
            if chunk.get("content")
        )

        return {
            "success": True,
            "document": {
                "id": document["id"],
                "filename": document["filename"],
                "file_type": document["file_type"],
                "status": document["status"],
                "created_at": document.get("created_at"),
            },
            "content": content,
            "chunks": [
                {
                    "chunk_index": chunk.get("chunk_index"),
                    "content": chunk.get("content", ""),
                }
                for chunk in chunks
            ],
            "file_url": file_url,
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception(
            "document_content_load_failed document_id=%s",
            document_id,
        )
        raise HTTPException(
            status_code=500,
            detail="Unable to load document content.",
        )


# ==============================
# RENAME DOCUMENT
# ==============================

@router.patch("/{document_id}")
def rename_document(
    document_id: str,
    request: RenameDocumentRequest,
    current_user: dict = Depends(get_current_user),
):
    """Rename a document belonging to the authenticated user."""

    clerk_user_id = current_user["clerk_user_id"]
    new_filename = request.filename.strip()

    if not new_filename:
        raise HTTPException(
            status_code=400,
            detail="Filename cannot be empty.",
        )

    if (
        Path(new_filename).name != new_filename
        or "/" in new_filename
        or "\\" in new_filename
    ):
        raise HTTPException(
            status_code=400,
            detail="Invalid filename.",
        )

    try:
        # Find only the authenticated user's document.
        existing = (
            supabase.table("documents")
            .select("id, filename, file_type")
            .eq("id", document_id)
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not existing.data:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        document = existing.data[0]

        # Preserve the original file extension.
        new_extension = Path(new_filename).suffix.lower()

        if new_extension != f".{document['file_type'].lower()}":
            raise HTTPException(
                status_code=400,
                detail="The original file extension cannot be changed.",
            )

        # Update the database filename.
        supabase.table("documents").update({
            "filename": new_filename,
        }).eq("id", document_id).eq(
            "user_id", clerk_user_id
        ).execute()

        return {
            "success": True,
            "message": "Document renamed successfully.",
            "document": {
                "id": document_id,
                "old_filename": document["filename"],
                "new_filename": new_filename,
            },
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception(
            "document_rename_failed document_id=%s",
            document_id,
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to rename document.",
        )
# ==============================
# DELETE DOCUMENT
# ==============================

@router.delete("/{document_id}")
def delete_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Delete an authenticated user's document, chunks and Storage file."""

    clerk_user_id = current_user["clerk_user_id"]

    try:
        # 1. Find the document and verify ownership.
        response = (
            supabase.table("documents")
            .select("id, filename, file_path")
            .eq("id", document_id)
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        document = response.data[0]
        storage_path = document.get("file_path")

        # 2. Delete the original file from private Supabase Storage only
        #    when the path belongs to this authenticated user's folder.
        if (
            storage_path
            and storage_path.startswith(f"{clerk_user_id}/")
        ):
            supabase.storage.from_(BUCKET_NAME).remove([
                storage_path
            ])

        # 3. Delete associated document chunks.
        supabase.table("document_chunks").delete().eq(
            "document_id", document_id
        ).execute()

        # 4. Delete document metadata.
        supabase.table("documents").delete().eq(
            "id", document_id
        ).eq(
            "user_id", clerk_user_id
        ).execute()

        return {
            "success": True,
            "message": "Document deleted successfully.",
            "document": {
                "id": document_id,
                "filename": document["filename"],
            },
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception(
            "document_delete_failed document_id=%s",
            document_id,
        )

        raise HTTPException(
            status_code=500,
            detail="Unable to delete document.",
        )
# ==============================
# REINDEX DOCUMENT
# ==============================

@router.post("/{document_id}/reindex")
def reindex_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Reprocess a stored document and regenerate its RAG chunks."""

    clerk_user_id = current_user["clerk_user_id"]

    try:
        # 1. Find document and verify ownership.
        response = (
            supabase.table("documents")
            .select("id, filename, file_path, file_type, status")
            .eq("id", document_id)
            .eq("user_id", clerk_user_id)
            .execute()
        )

        if not response.data:
            raise HTTPException(
                status_code=404,
                detail="Document not found.",
            )

        document = response.data[0]
        storage_path = document.get("file_path")
        extension = f".{document['file_type'].lower()}"

        if not storage_path or not storage_path.startswith(
            f"{clerk_user_id}/"
        ):
            raise HTTPException(
                status_code=400,
                detail="Original file is unavailable in document storage.",
            )

        # 2. Download original file from private Supabase Storage.
        file_bytes = supabase.storage.from_(
            BUCKET_NAME
        ).download(storage_path)

        if not file_bytes:
            raise HTTPException(
                status_code=400,
                detail="Stored document is empty.",
            )

        # 3. Extract text, create chunks, generate embeddings, then replace
        # previous chunks with the newly generated ones.
        with tempfile.NamedTemporaryFile(
            suffix=extension,
            delete=True,
        ) as temporary_file:

            temporary_file.write(file_bytes)
            temporary_file.flush()

            try:
                result = process_document(
                    file_path=temporary_file.name,
                    document_id=document_id,
                    replace_existing=True,
                )
            except ValueError as processing_error:
                if "No readable text" in str(processing_error):
                    raise HTTPException(
                        status_code=400,
                        detail="No readable text found in document.",
                    ) from processing_error
                raise

        if result is None:
            raise HTTPException(
                status_code=400,
                detail="No readable text found in document.",
            )

        total_chunks = result["chunks"]

        # 4. Update document status.
        supabase.table("documents").update({
            "status": "processed",
        }).eq(
            "id", document_id
        ).eq(
            "user_id", clerk_user_id
        ).execute()

        return {
            "success": True,
            "message": "Document reindexed successfully.",
            "document": {
                "id": document_id,
                "filename": document["filename"],
                "status": "processed",
                "total_chunks": total_chunks,
            },
        }

    except HTTPException:
        raise

    except Exception:
        logger.exception(
            "document_reindex_failed document_id=%s",
            document_id,
        )

        # Mark processing failure.
        try:
            supabase.table("documents").update({
                "status": "failed",
            }).eq(
                "id", document_id
            ).eq(
                "user_id", clerk_user_id
            ).execute()
        except Exception:
            logger.exception(
                "document_reindex_status_update_failed document_id=%s",
                document_id,
            )

        raise HTTPException(
            status_code=500,
            detail="Unable to reindex document.",
        )