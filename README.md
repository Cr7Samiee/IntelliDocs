# IntelliDocs 📚🤖
### AI-Powered Document Intelligence Assistant Using RAG

IntelliDocs is an AI-powered document assistant designed to help users understand, explore, and interact with their documents through natural language conversations.

By leveraging **Retrieval-Augmented Generation (RAG)**, the application aims to transform static documents into interactive knowledge sources where users can ask questions, retrieve relevant information, generate summaries, and receive context-aware responses.

The project combines modern web technologies, Large Language Models (LLMs), semantic search, and vector databases to create an intelligent document interaction platform.

---

## 🎯 Project Objectives

- Simplify information retrieval from large documents.
- Enable natural language interaction with uploaded documents.
- Generate context-aware responses using RAG.
- Retrieve relevant document sections through vector similarity search.
- Provide source references to improve answer transparency.
- Explore practical applications of Large Language Models.
- Develop a modular and scalable AI-powered application.

---

## ✨ Key Features

### 📄 Document Management
- PDF document upload.
- Document processing and text extraction.
- Document organization and management.
- Document history.

### 💬 Intelligent Document Chat
- Ask questions about uploaded documents.
- Context-aware question answering.
- Retrieve relevant information from document content.
- Display source references for generated answers.

### 🧠 AI-Powered Capabilities
- Retrieval-Augmented Generation.
- Semantic document search.
- AI-powered document summarization.
- Topic explanation and information extraction.
- Automatic MCQ generation.

### 🔐 User Management
- User registration and login.
- Authentication and authorization.
- Personal document management.
- Chat history.

---

## 🛠️ Technology Stack

| Component | Technology |
|---|---|
| Frontend | React.js |
| Frontend Tooling | Vite |
| Styling | Tailwind CSS |
| Backend | Python, FastAPI |
| Request Validation | Pydantic |
| AI Orchestration | LangChain |
| Large Language Model | Google Gemini |
| Embedding Models | Hugging Face |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Vector Search | pgvector |
| File Storage | Supabase Storage |
| API Testing | Postman, Swagger UI |
| Automated Testing | Pytest, Selenium |
| Version Control | Git, GitHub |

---

## 🏗️ System Architecture

IntelliDocs follows a modular client-server architecture in which the React frontend communicates with the FastAPI backend. The backend coordinates authentication, document processing, database operations, and AI-related services.

The planned RAG architecture connects document ingestion with query processing to retrieve relevant information before generating responses.

```text
                       USER
                         |
                         v
                  REACT FRONTEND
                         |
                         v
                  FASTAPI BACKEND
                         |
              +----------+----------+
              |                     |
              v                     v
        AUTHENTICATION        APPLICATION LOGIC
              |                     |
              v                     v
         SUPABASE AUTH           LANGCHAIN
                                    |
                         +----------+----------+
                         |                     |
                         v                     v
                  DOCUMENT PIPELINE      QUERY PIPELINE
                         |                     |
                         v                     v
                  PDF EXTRACTION       QUERY EMBEDDING
                         |                     |
                         v                     v
                    CHUNKING            VECTOR SEARCH
                         |                     |
                         v                     v
                   EMBEDDINGS          SUPABASE PGVECTOR
                         |                     |
                         +----------+----------+
                                    |
                                    v
                               GEMINI LLM
                                    |
                                    v
                              AI RESPONSE
                                    |
                                    v
                              REACT FRONTEND
```

---

## 🔄 How Retrieval-Augmented Generation Works

IntelliDocs uses a RAG workflow to generate answers based on the content of uploaded documents.

**1. Document Upload**

The user uploads a PDF document through the React interface.

**2. Text Extraction**

The FastAPI backend extracts readable text from the uploaded document.

**3. Text Chunking**

The extracted text is divided into smaller, manageable chunks.

**4. Embedding Generation**

Hugging Face embedding models convert text chunks into numerical vector representations.

**5. Vector Storage**

The generated embeddings, document content, and associated metadata are stored in PostgreSQL using pgvector.

**6. Question Processing**

The user's question is converted into an embedding using the embedding model.

**7. Similarity Search**

The system searches for document chunks that are semantically similar to the user's question.

**8. Context Retrieval**

The most relevant chunks are retrieved and prepared as context for the language model.

**9. Response Generation**

Google Gemini uses the retrieved context to generate a relevant, context-aware response.

**10. Response Delivery**

The generated answer and available source references are returned to the React frontend.

---

## 📂 Project Structure

The application follows a modular folder structure that separates frontend development, backend services, AI processing, and testing.

```text
IntelliDocs/
│
├── frontend/
│   │
│   ├── public/
│   │
│   ├── src/
│   │   ├── components/       # Reusable UI components
│   │   ├── pages/            # Application pages
│   │   ├── services/         # API communication
│   │   ├── data/             # Frontend data and configuration
│   │   ├── App.jsx
│   │   └── main.jsx
│   │
│   ├── .env                  # Frontend environment variables
│   └── package.json
│
├── backend/
│   │
│   ├── api/
│   │   └── routes/           # API endpoints
│   │       ├── auth.py
│   │       ├── documents.py
│   │       └── chat.py
│   │
│   ├── services/             # External service integrations
│   │   └── supabase_client.py
│   │
│   ├── rag/                  # RAG processing modules
│   │   ├── loader.py         # PDF loading and extraction
│   │   ├── chunker.py        # Text chunking
│   │   ├── embeddings.py     # Embedding generation
│   │   ├── retriever.py      # Similarity search
│   │   └── generator.py      # LLM response generation
│   │
│   ├── main.py               # FastAPI application entry point
│   ├── database.py           # Database operations
│   ├── config.py             # Application configuration
│   ├── .env                  # Backend environment variables
│   └── requirements.txt
│
├── tests/
│   ├── unit/                 # Unit tests
│   ├── integration/          # Integration tests
│   └── ui/                   # Browser automation tests
│
├── docs/                     # Project documentation
│
├── .gitignore
└── README.md
```

*The structure represents the intended modular organization of the application and may evolve as additional functionality is introduced.*

---

## 🧪 Testing Approach

Software quality and reliability are important considerations in IntelliDocs.

The testing strategy includes:

| Testing Type | Tool | Purpose |
|---|---|---|
| API Testing | Postman | Validate API requests and responses |
| API Documentation | Swagger UI | Explore and test API endpoints |
| Unit Testing | Pytest | Verify individual components |
| Integration Testing | Pytest | Test interactions between services |
| UI Testing | Selenium | Automate browser interactions |
| Database Testing | Supabase SQL | Verify database operations |

---

## 🧠 Core Concepts Explored

The project incorporates several concepts from AI and software engineering:

- Retrieval-Augmented Generation (RAG).
- Large Language Models (LLMs).
- Natural Language Processing (NLP).
- Text embeddings.
- Vector databases.
- Semantic search.
- Cosine similarity.
- REST API architecture.
- Authentication and authorization.
- Full-stack application development.
- Software Quality Assurance.

---

## 🚀 Future Scope

IntelliDocs is designed with room for additional capabilities, including:

- Support for additional document formats.
- Multi-document question answering.
- Advanced conversational memory.
- Improved source citations and document references.
- Personalized AI learning assistance.
- Advanced document analytics.
- Cloud deployment and scalability.

---

## 👨‍💻 Developer

**Samir Poudel**

BIT Student | Exploring AI Engineering, Full-Stack Development, and Software Quality Assurance.

---

⭐ IntelliDocs — Transforming documents into interactive knowledge.
