import tempfile
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    UploadFile,
    File,
)
from pydantic import BaseModel, Field

from services.clerk_auth import get_current_user
from services.supabase_client import supabase
from services.notifications import create_notification

from rag.loader import load_document
from rag.chunker import chunk_documents
from rag.embeddings import embed_documents
from rag.vector_store import store_document_chunks


router = APIRouter(prefix="/documents", tags=["Documents"])

BUCKET_NAME = "documents"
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
            .select("id, filename, file_type, status, created_at")
            .eq("user_id", clerk_user_id)
            .order("created_at", desc=True)
            .execute()
        )

        documents = response.data or []

        return {
            "success": True,
            "total": len(documents),
            "documents": documents,
        }

    except Exception as error:
        print("Document retrieval error:", repr(error))
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve documents.",
        )


# ==============================
# UPLOAD DOCUMENT
# ==============================

@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user),
):
    """Upload, store and process a document for the authenticated user."""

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

        # Each user's files are stored in a separate folder.
        storage_path = (
            f"{clerk_user_id}/{document_id}/{filename}"
        )

        content_type = (
            file.content_type or "application/octet-stream"
        )

        # Upload original file to private Supabase Storage.
        supabase.storage.from_(BUCKET_NAME).upload(
            storage_path,
            file_bytes,
            {
                "content-type": content_type,
                "upsert": "false",
            },
        )

        # Create document metadata.
        supabase.table("documents").insert({
            "id": document_id,
            "user_id": clerk_user_id,
            "filename": filename,
            "file_path": storage_path,
            "file_type": extension.lstrip("."),
            "status": "processing",
        }).execute()

        # Process the file using existing RAG modules.
        try:
            with tempfile.NamedTemporaryFile(
                suffix=extension,
                delete=True,
            ) as temporary_file:

                temporary_file.write(file_bytes)
                temporary_file.flush()

                loaded_documents = load_document(
                    temporary_file.name
                )

                chunks = chunk_documents(loaded_documents)

                embeddings = embed_documents([
                    chunk.page_content for chunk in chunks
                ])

                total_chunks = store_document_chunks(
                    document_id=document_id,
                    chunks=chunks,
                    embeddings=embeddings,
                )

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

            return {
                "success": True,
                "message": "Document uploaded and processed successfully.",
                "document": {
                    "id": document_id,
                    "filename": filename,
                    "file_type": extension.lstrip("."),
                    "status": "processed",
                    "size_bytes": len(file_bytes),
                    "total_chunks": total_chunks,
                },
            }

        except Exception as processing_error:
            print(
                "Document processing error:",
                repr(processing_error),
            )

            supabase.table("documents").update({
                "status": "failed",
            }).eq("id", document_id).eq(
                "user_id", clerk_user_id
            ).execute()

            try:
                create_notification(
                    user_id=clerk_user_id,
                    title="Document processing failed",
                    description=f"'{filename}' could not be indexed. Please try again.",
                    notification_type="error",
                    link="/documents",
                )
            except Exception:
                pass

            return {
                "success": False,
                "message": "Document uploaded but processing failed.",
                "document": {
                    "id": document_id,
                    "filename": filename,
                    "status": "failed",
                },
            }

    except HTTPException:
        raise

    except Exception as error:
        print("Document upload error:", repr(error))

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
            except Exception as url_error:
                print("Signed URL error:", repr(url_error))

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

    except Exception as error:
        print("Document content error:", repr(error))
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

    except Exception as error:
        print("Document rename error:", repr(error))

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

        # 2. Delete the original file from private Supabase Storage.
        if storage_path:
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

    except Exception as error:
        print("Document deletion error:", repr(error))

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

        # 3. Extract text, create chunks and generate embeddings.
        with tempfile.NamedTemporaryFile(
            suffix=extension,
            delete=True,
        ) as temporary_file:

            temporary_file.write(file_bytes)
            temporary_file.flush()

            loaded_documents = load_document(
                temporary_file.name
            )

            chunks = chunk_documents(loaded_documents)

            if not chunks:
                raise HTTPException(
                    status_code=400,
                    detail="No readable text found in document.",
                )

            embeddings = embed_documents([
                chunk.page_content for chunk in chunks
            ])

        # 4. Replace previous chunks with newly generated chunks.
        supabase.table("document_chunks").delete().eq(
            "document_id", document_id
        ).execute()

        total_chunks = store_document_chunks(
            document_id=document_id,
            chunks=chunks,
            embeddings=embeddings,
        )

        # 5. Update document status.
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

    except Exception as error:
        print("Document reindex error:", repr(error))

        # Mark processing failure.
        try:
            supabase.table("documents").update({
                "status": "failed",
            }).eq(
                "id", document_id
            ).eq(
                "user_id", clerk_user_id
            ).execute()
        except Exception as status_error:
            print("Status update error:", repr(status_error))

        raise HTTPException(
            status_code=500,
            detail="Unable to reindex document.",
        )