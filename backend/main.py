import logging
import os
from pathlib import Path

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from api.documents import router as documents_router
from api.chat import router as chat_router
from api.ai_models import router as ai_models_router
from api.summaries import router as summaries_router
from api.flashcards import router as flashcards_router
from api.notifications import router as notifications_router
from api.quizzes import router as quizzes_router

from services.clerk_auth import get_current_user
from services.supabase_client import supabase
from services.storage_usage import resolve_documents_storage


# Load backend environment variables
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=LOG_LEVEL,
    format="%(asctime)s %(levelname)s %(name)s %(message)s",
)
logging.getLogger("rag").setLevel(LOG_LEVEL)

CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY")


# ==============================
# FASTAPI APPLICATION
# ==============================

app = FastAPI(
    title="IntelliDocs API",
    description="An AI-powered document assistant.",
    version="1.0.0"
)


# Register API routers
app.include_router(documents_router)
app.include_router(chat_router)
app.include_router(ai_models_router)
app.include_router(summaries_router)
app.include_router(flashcards_router)
app.include_router(notifications_router)
app.include_router(quizzes_router)


# ==============================
# CORS CONFIGURATION
# ==============================

def _get_allowed_origins() -> list[str]:
    """Allow frontend origins configured via Render/Vercel environment."""
    configured = os.getenv("CORS_ORIGINS") or os.getenv(
        "CLERK_AUTHORIZED_PARTIES", ""
    )
    origins = [
        origin.strip().rstrip("/")
        for origin in configured.split(",")
        if origin.strip()
    ]
    return origins or ["http://localhost:5173"]


ALLOWED_ORIGINS = _get_allowed_origins()

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# ==============================
# HOME ROUTE
# ==============================

@app.get("/")
def home():
    return {
        "project": "IntelliDocs",
        "message": "Welcome to IntelliDocs – Your Intelligent Document Assistant!",
        "description": (
            "Upload, explore, and interact with your documents "
            "using AI-powered features."
        ),
        "status": "API is running successfully",
        "version": "1.0.0"
    }


# ==============================
# BACKEND HEALTH CHECK
# ==============================

@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "IntelliDocs API",
        "message": "Backend is running successfully"
    }


# ==============================
# SUPABASE DATABASE HEALTH CHECK
# ==============================

@app.get("/supabase-health")
def supabase_health_check():
    try:
        supabase.table("users").select("id").limit(1).execute()

        return {
            "status": "connected",
            "service": "Supabase PostgreSQL",
            "message": "Successfully connected to Supabase database."
        }

    except Exception as error:
        print("Supabase health check error:", repr(error))

        raise HTTPException(
            status_code=503,
            detail="Unable to connect to Supabase database."
        )


# ==============================
# ABOUT ROUTE
# ==============================

@app.get("/about")
def about():
    return {
        "project": "IntelliDocs",
        "purpose": "AI-powered Document Assistant",
        "architecture": "Retrieval-Augmented Generation (RAG)",
        "technologies": [
            "FastAPI",
            "React",
            "Clerk Authentication",
            "LangChain",
            "Hugging Face",
            "Ollama",
            "Supabase PostgreSQL",
            "Supabase Storage",
            "pgvector"
        ]
    }


# ==============================
# CLERK AUTHENTICATION CHECK
# ==============================

@app.get("/auth/me")
def get_authenticated_user(
    current_user: dict = Depends(get_current_user)
):
    return {
        "status": "authenticated",
        "message": "Clerk authentication successful!",
        "user_id": current_user["clerk_user_id"]
    }


# ==============================
# SYNCHRONIZE CLERK USER WITH SUPABASE
# ==============================

@app.post("/auth/sync")
def sync_user(
    current_user: dict = Depends(get_current_user)
):
    if not CLERK_SECRET_KEY:
        raise HTTPException(
            status_code=500,
            detail="Clerk secret key is not configured."
        )

    clerk_user_id = current_user["clerk_user_id"]

    try:
        # Retrieve verified user's profile from Clerk.
        response = httpx.get(
            f"https://api.clerk.com/v1/users/{clerk_user_id}",
            headers={
                "Authorization": f"Bearer {CLERK_SECRET_KEY}"
            },
            timeout=10.0
        )

        response.raise_for_status()
        clerk_user = response.json()

        # Extract primary email.
        email_addresses = clerk_user.get("email_addresses", [])
        primary_email_id = clerk_user.get("primary_email_address_id")

        primary_email = next(
            (
                email["email_address"]
                for email in email_addresses
                if email["id"] == primary_email_id
            ),
            None
        )

        # Extract profile information.
        first_name = clerk_user.get("first_name") or ""
        last_name = clerk_user.get("last_name") or ""

        full_name = f"{first_name} {last_name}".strip() or None

        user_data = {
            "id": clerk_user_id,
            "email": primary_email,
            "full_name": full_name,
            "avatar_url": clerk_user.get("image_url")
        }

        # Insert or update user in Supabase.
        supabase.table("users").upsert(
            user_data,
            on_conflict="id"
        ).execute()

        return {
            "status": "success",
            "message": "User synchronized successfully.",
            "user": user_data
        }

    except httpx.HTTPError as error:
        print("Clerk synchronization error:", repr(error))

        raise HTTPException(
            status_code=502,
            detail="Unable to retrieve user profile from Clerk."
        )

    except Exception as error:
        print("Supabase user synchronization error:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Unable to synchronize user with Supabase."
        )


# ==============================
# DASHBOARD STATISTICS
# ==============================

@app.get("/dashboard/stats")
def get_dashboard_stats(
    current_user: dict = Depends(get_current_user)
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        # Retrieve only the authenticated user's own documents, newest
        # first. Ownership is always derived from the verified Clerk token.
        response = (
            supabase.table("documents")
            .select(
                "id, filename, file_type, status, created_at, "
                "file_path, size_bytes"
            )
            .eq("user_id", clerk_user_id)
            .order("created_at", desc=True)
            .execute()
        )

        documents = response.data or []

        usage = resolve_documents_storage(
            clerk_user_id,
            documents,
        )

        resolved_documents = usage["documents"]

        recent_documents = [
            {
                "id": document.get("id"),
                "filename": document.get("filename"),
                "file_type": document.get("file_type"),
                "status": document.get("status"),
                "created_at": document.get("created_at"),
                "size_bytes": document.get("size_bytes"),
            }
            for document in resolved_documents[:5]
        ]

        return {
            "total_documents": len(documents),
            "total_queries": 0,
            "storage_used": usage["storage_used"],
            "storage_known_bytes": usage["known_bytes"],
            "storage_unmeasured_documents": len(
                usage["unmeasured_document_ids"]
            ),
            "recent_documents": recent_documents,
        }

    except Exception as error:
        print("Dashboard statistics error:", repr(error))

        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve dashboard statistics."
        )
