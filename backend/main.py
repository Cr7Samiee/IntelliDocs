
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from services.supabase_client import supabase
from api.routes.auth import router as auth_router


app = FastAPI(
    title="IntelliDocs API",
    description="An AI-powered document assistant built using Retrieval-Augmented Generation (RAG).",
    version="1.0.0"
)


# Register Authentication Routes
app.include_router(auth_router)


# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


# Home Route
@app.get("/")
def home():
    return {
        "project": "IntelliDocs",
        "message": "Welcome to IntelliDocs – Your Intelligent Document Assistant!",
        "description": "Upload, explore, and interact with your documents using AI-powered Retrieval-Augmented Generation.",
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


# Supabase Health Check
@app.get("/supabase-health")
def supabase_health_check():
    try:
        response = supabase.auth.get_user()

        return {
            "status": "connected",
            "service": "Supabase Auth",
            "message": "Successfully communicated with Supabase."
        }

    except Exception as e:
        return {
            "status": "error",
            "service": "Supabase Auth",
            "message": str(e)
        }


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
            "LangChain",
            "Google Gemini",
            "Hugging Face",
            "Supabase PostgreSQL",
            "pgvector"
        ]
    }
