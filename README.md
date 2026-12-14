# IntelliDocs 📚🤖

**An AI-Powered Document Assistant Using Retrieval-Augmented Generation (RAG)**

IntelliDocs is an AI-powered document assistant designed to help users understand, explore, and interact with their documents through natural language conversations.

By leveraging Retrieval-Augmented Generation (RAG), users will be able to upload documents, ask questions, generate summaries, and retrieve relevant information with contextual answers.

## 🎯 Project Objectives

- Simplify information retrieval from large documents.
- Enable natural language interaction with uploaded documents.
- Generate context-aware responses using RAG.
- Retrieve relevant document sections using vector similarity search.
- Provide source references to improve answer transparency.
- Explore practical applications of Large Language Models (LLMs).

## ✨ Planned Features

- 📄 PDF document upload and processing.
- 💬 Interactive document-based AI chat.
- 🧠 Context-aware question answering using RAG.
- 🔍 Semantic search using vector embeddings.
- 📝 AI-powered document summarization.
- 📖 Topic explanation and information extraction.
- 🎯 Automatic MCQ generation.
- 📚 Document management and chat history.
- 🔗 Source references for generated answers.

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Backend | Python, FastAPI |
| AI Framework | LangChain |
| Large Language Model | Google Gemini |
| Embedding Models | Hugging Face |
| Database | Supabase PostgreSQL |
| Vector Search | pgvector |
| File Storage | Supabase Storage |
| Version Control | Git & GitHub |

## 🏗️ System Architecture

The proposed application follows a Retrieval-Augmented Generation architecture.

```text
                 USER
                   |
                   v
            React Frontend
                   |
                   v
             FastAPI Backend
                   |
                   v
              LangChain
                   |
          +--------+--------+
          |                 |
          v                 v
    Document Pipeline   Query Pipeline
          |                 |
          v                 v
    PDF Extraction     Query Embedding
          |                 |
          v                 v
     Text Chunking     Vector Similarity
          |                 |
          v                 v
    Hugging Face       Supabase + pgvector
     Embeddings              |
          |                  v
          v             Relevant Chunks
    Supabase Storage         |
    + PostgreSQL             |
          |                  |
          +--------+---------+
                   |
                   v
             Gemini LLM
                   |
                   v
             AI Response
                   |
                   v
             React Frontend
```

## 🔄 How RAG Works

1. **Document Upload:** Users upload PDF documents.
2. **Text Extraction:** The backend extracts text from uploaded documents.
3. **Text Chunking:** Extracted text is divided into smaller chunks.
4. **Embedding Generation:** Hugging Face embedding models convert chunks into numerical vectors.
5. **Vector Storage:** Embeddings and their associated text are stored in PostgreSQL using pgvector.
6. **Question Processing:** The user's question is converted into an embedding.
7. **Similarity Search:** Relevant document chunks are retrieved using vector similarity search.
8. **Response Generation:** Retrieved context is provided to Google Gemini to generate a relevant answer.
9. **Response Delivery:** The generated response is returned to the frontend.

## 📂 Planned Project Structure

```text
IntelliDocs/
│
├── frontend/              # React application
│
├── backend/               # FastAPI application
│   ├── rag/
│   │   ├── loader.py
│   │   ├── chunker.py
│   │   ├── embeddings.py
│   │   ├── retriever.py
│   │   └── generator.py
│   │
│   ├── main.py
│   ├── database.py
│   ├── config.py
│   └── requirements.txt
│
├── docs/                  # Project documentation
│
├── .gitignore
└── README.md
```

## 🚀 Project Status

**Currently in Development 🚧**

The project is being developed incrementally, starting with the application structure, database integration, document processing, and RAG implementation.

Features will be added and documented as development progresses.

## 🎓 Learning Goals

This project is also an opportunity to explore and implement:

- Retrieval-Augmented Generation (RAG).
- Large Language Models (LLMs).
- Natural Language Processing (NLP).
- Text embeddings and vector databases.
- Semantic search and cosine similarity.
- REST API development.
- Database integration.
- Full-stack AI application development.

## 👨‍💻 Developer

**Samir Poudel**

BIT Student | Exploring AI/ML, RAG, and Cybersecurity.

---

⭐ If you find this project interesting, feel free to explore its development!