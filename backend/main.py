from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="IntelliDocs API",
    description="An AI-powered document assistant built using Retrieval-Augmented Generation (RAG).",
    version="1.0.0"
)

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)


@app.get("/")
def home():
    return {
        "project": "IntelliDocs",
        "message": "Welcome to IntelliDocs – Your Intelligent Document Assistant!",
        "description": "Upload, explore, and interact with your documents using AI-powered Retrieval-Augmented Generation.",
        "status": "API is running successfully",
        "version": "1.0.0"
    }


@app.get("/health")
def health_check():
    return {
        "status": "healthy",
        "service": "IntelliDocs Backend",
        "message": "All systems are operational."
    }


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