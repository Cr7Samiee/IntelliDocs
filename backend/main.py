
import os
from pathlib import Path

import httpx
from api.documents import router as documents_router
from dotenv import load_dotenv
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from services.clerk_auth import get_current_user
from services.supabase_client import supabase
from api.chat import router as chat_router
from api.ai_models import router as ai_models_router
from api.summaries import router as summaries_router
from api.notifications import router as notifications_router

# Load backend environment variables
BASE_DIR = Path(__file__).resolve().parent
load_dotenv(BASE_DIR / ".env")

CLERK_SECRET_KEY = os.getenv("CLERK_SECRET_KEY")

app = FastAPI(
    title="IntelliDocs API",
    description="An AI-powered document assistant.",
    version="1.0.0"
)
app.include_router(documents_router)
app.include_router(chat_router)
app.include_router(ai_models_router)
app.include_router(summaries_router)
app.include_router(notifications_router)

# CORS Configuration
ALLOWED_ORIGINS = [
    "http://localhost:5173",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


# Home Route
@app.get("/")
def home():
    return {
        "project": "IntelliDocs",
        "message": "Welcome to IntelliDocs – Your Intelligent Document Assistant!",
        "description": "Upload, explore, and interact with your documents using AI-powered features.",
        "status": "API is running successfully",
        "version": "1.0.0"
    }


# Backend Health Check
@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "IntelliDocs API",
        "message": "Backend is running successfully"
    }


# Supabase Database Health Check
@app.get("/supabase-health")
def supabase_health_check():
    try:
        supabase.table("users").select("id").limit(1).execute()

        return {
            "status": "connected",
            "service": "Supabase PostgreSQL",
            "message": "Successfully connected to Supabase database."
        }

    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Unable to connect to Supabase database."
        )


# About Route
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
            "Google Gemini",
            "Hugging Face",
            "Supabase PostgreSQL",
            "Supabase Storage",
            "pgvector"
        ]
    }


# Protected Clerk Authentication Check
@app.get("/auth/me")
def get_authenticated_user(
    current_user: dict = Depends(get_current_user)
):
    return {
        "status": "authenticated",
        "message": "Clerk authentication successful!",
        "user_id": current_user["clerk_user_id"]
    }


# Synchronize Clerk User with Supabase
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
        # Retrieve verified user's profile from Clerk
        response = httpx.get(
            f"https://api.clerk.com/v1/users/{clerk_user_id}",
            headers={
                "Authorization": f"Bearer {CLERK_SECRET_KEY}"
            },
            timeout=10.0
        )

        response.raise_for_status()
        clerk_user = response.json()

        # Extract primary email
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

        # Extract profile information
        first_name = clerk_user.get("first_name") or ""
        last_name = clerk_user.get("last_name") or ""

        full_name = f"{first_name} {last_name}".strip() or None

        user_data = {
            "id": clerk_user_id,
            "email": primary_email,
            "full_name": full_name,
            "avatar_url": clerk_user.get("image_url")
        }

        # Insert or update user in Supabase
        supabase.table("users").upsert(
            user_data,
            on_conflict="id"
        ).execute()

        return {
            "status": "success",
            "message": "User synchronized successfully.",
            "user": user_data
        }

    except httpx.HTTPError:
        raise HTTPException(
            status_code=502,
            detail="Unable to retrieve user profile from Clerk."
        )

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to synchronize user with Supabase."
        )


# Dashboard statistics for the authenticated user
@app.get("/dashboard/stats")
def get_dashboard_stats(
    current_user: dict = Depends(get_current_user)
):
    clerk_user_id = current_user["clerk_user_id"]

    try:
        # Exact count of all documents belonging to the authenticated user.
        count_response = (
            supabase.table("documents")
            .select("*", count="exact")
            .eq("user_id", clerk_user_id)
            .execute()
        )
        total_documents = count_response.count if count_response.count is not None else 0

        # Latest five documents for the authenticated user.
        recent_response = (
            supabase.table("documents")
            .select("id, filename, file_type, status, created_at")
            .eq("user_id", clerk_user_id)
            .order("created_at", desc=True)
            .limit(5)
            .execute()
        )
        recent_documents = recent_response.data or []

        return {
            "total_documents": total_documents,
            "total_queries": 0,
            "storage_used": None,
            "recent_documents": recent_documents,
        }

    except Exception:
        raise HTTPException(
            status_code=500,
            detail="Unable to retrieve dashboard statistics."
        )
