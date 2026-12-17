const DOCUMENT_SUMMARIES = {
  "enterprise-rag-architecture": {
    executive:
      "Enterprise_RAG_Architecture_v2.pdf details a production Retrieval-Augmented Generation pipeline built on FastAPI, LangChain, pgvector, and Google Gemini. Semantic chunking with 15% overlap paired with a fine-tuned bi-encoder delivers 92.6% Recall@5 at 29 ms query latency.",
    bullets: [
      "Decouples parametric LLM weights from verifiable domain knowledge stored in Supabase pgvector.",
      "Semantic chunking (512-token window, 15% overlap) improves Recall@5 by +11.4 points over fixed chunking.",
      "Supervised fine-tuning on paired query-passage examples boosts dense retrieval recall by 18.4%.",
      "Every generated answer binds inline citations back to exact page numbers and chunk IDs.",
    ],
    sections: [
      {
        heading: "1. System Overview & Ingestion",
        body: "Documents are parsed asynchronously, normalized into clean UTF-8 spans, and tagged with page/section metadata prior to embedding.",
        citation: "Page 2, Section 1.2",
      },
      {
        heading: "2. Retrieval & Embedding Pipeline",
        body: "Dense bi-encoder embeddings are indexed using HNSW in pgvector with cosine similarity and metadata filtering.",
        citation: "Page 4, Section 2.1",
      },
      {
        heading: "3. Grounded Response Synthesis",
        body: "Top-K passages are injected into a structured prompt template enforcing strict source attribution and refusal on low confidence.",
        citation: "Page 9, Section 3.4",
      },
    ],
    concepts: ["pgvector HNSW", "Semantic Chunking", "Bi-Encoder Fine-Tuning", "Grounded Citations"],
    readingTime: "6 min read",
    chunksAnalyzed: 48,
  },
  "q4-customer-research": {
    executive:
      "Q4_Customer_Research_Synthesis.docx consolidates findings from 34 enterprise interviews across legal, biotech, and engineering teams, identifying source verifiability and fast cross-document retrieval as top adoption drivers.",
    bullets: [
      "82% of interviewed analysts spend over 4 hours weekly cross-referencing multi-PDF compliance reports.",
      "Inline clickable page citations are the #1 requested trust feature before team-wide rollout.",
      "Automated MCQ and onboarding briefs cut new-hire ramp time by 35% in pilot cohorts.",
    ],
    sections: [
      {
        heading: "1. Interview Cohort Breakdown",
        body: "Covers 34 power users across 18 organizations managing 500 to 10,000 technical documents.",
        citation: "Page 1, Overview",
      },
      {
        heading: "2. Core Workflow Bottlenecks",
        body: "Keyword search misses conceptual phrasing; legacy tools lack synthesis across multiple uploaded files.",
        citation: "Page 3, Findings",
      },
    ],
    concepts: ["Citation Trust", "Cross-Doc Search", "Onboarding Velocity", "Enterprise Pilot"],
    readingTime: "4 min read",
    chunksAnalyzed: 22,
  },
  "clinical-trial-summary": {
    executive:
      "Clinical_Trial_Summary_Notes.txt summarizes a 12-week randomized Phase II study of 240 adult participants evaluating biomarker stabilization, protocol adherence, and adverse event profiles.",
    bullets: [
      "240 participants randomized 1:1 into treatment and placebo cohorts across 6 clinical sites.",
      "Primary endpoint achieved statistical significance (p < 0.01) at Week 8 evaluation.",
      "Adherence exceeded 94% with zero severe treatment-related adverse events reported.",
    ],
    sections: [
      {
        heading: "1. Cohort & Randomization Design",
        body: "Double-blind 1:1 allocation stratified by baseline biomarker tier and site location.",
        citation: "Section 1, Protocol",
      },
      {
        heading: "2. Efficacy & Safety Outcomes",
        body: "Sustained improvement persisted through Week 12 follow-up with favorable tolerability.",
        citation: "Section 3, Results",
      },
    ],
    concepts: ["Phase II Trial", "Biomarker Endpoint", "1:1 Randomization", "Safety Profile"],
    readingTime: "3 min read",
    chunksAnalyzed: 16,
  },
  "onboarding-knowledge-base": {
    executive:
      "Onboarding_Knowledge_Base.md documents the local development setup, repository conventions, environment variables, and deployment checklist for IntelliDocs contributors.",
    bullets: [
      "Frontend runs on React + Vite + Tailwind CSS configured via VITE_API_URL.",
      "Backend uses FastAPI with Supabase Auth, PostgreSQL pgvector, and LangChain RAG modules.",
      "PR checks enforce clean linting, responsive UI tokens, and end-to-end auth verification.",
    ],
    sections: [
      {
        heading: "1. Local Environment Setup",
        body: "Install Node 20+ for frontend and Python 3.12+ virtual environment for FastAPI services.",
        citation: "Section 1, Setup",
      },
      {
        heading: "2. Architecture & Ownership",
        body: "Frontend consumes REST endpoints cleanly via services/api.js while RAG modules remain decoupled.",
        citation: "Section 2, Architecture",
      },
    ],
    concepts: ["Vite + React", "FastAPI", "Supabase Auth", "RAG Decoupling"],
    readingTime: "2 min read",
    chunksAnalyzed: 12,
  },
};

const DOCUMENT_MCQS = {
  "enterprise-rag-architecture": [
    {
      id: "rag-q1",
      difficulty: "easy",
      question: "Which vector extension is used in PostgreSQL to store and search document embeddings?",
      options: ["pg_trgm", "pgvector", "PostGIS", "TimescaleDB"],
      correctIndex: 1,
      explanation: "Section 2 specifies that dense chunk embeddings are stored and queried in Supabase PostgreSQL via pgvector.",
      citation: "Page 4, Section 2",
    },
    {
      id: "rag-q2",
      difficulty: "medium",
      question: "What Recall@5 score did semantic chunking with a 15% overlap achieve in Table 2.1?",
      options: ["81.2%", "88.4%", "92.6%", "96.1%"],
      correctIndex: 2,
      explanation: "Table 2.1 reports 92.6% Recall@5 at 29 ms latency for semantic chunking with 15% overlap, compared to 81.2% for fixed 512-token windows.",
      citation: "Page 4, Table 2.1",
    },
    {
      id: "rag-q3",
      difficulty: "medium",
      question: "How much did supervised fine-tuning on paired query-passage examples improve top-5 recall?",
      options: ["6.5%", "11.4%", "18.4%", "24.0%"],
      correctIndex: 2,
      explanation: "Section 2.1 states that fine-tuning the bi-encoder improved top-5 recall by 18.4% over zero-shot baselines.",
      citation: "Page 4, Section 2.1",
    },
    {
      id: "rag-q4",
      difficulty: "hard",
      question: "What is the primary architectural reason RAG decouples parametric weights from domain knowledge?",
      options: [
        "To eliminate the need for tokenizers during inference",
        "To enable verifiable, up-to-date citations without retraining the LLM",
        "To compress PDF files into smaller binary blobs",
        "To replace cosine similarity with exact string matching",
      ],
      correctIndex: 1,
      explanation: "Decoupling allows dynamic document updates and verifiable chunk-level citations without costly LLM retraining.",
      citation: "Page 4, Section 2",
    },
    {
      id: "rag-q5",
      difficulty: "easy",
      question: "What latency was recorded for semantic chunking with 15% overlap in Table 2.1?",
      options: ["14 ms", "24 ms", "29 ms", "45 ms"],
      correctIndex: 2,
      explanation: "Table 2.1 lists 29 ms latency for semantic + 15% overlap versus 24 ms for fixed 512 tokens.",
      citation: "Page 4, Table 2.1",
    },
  ],
  "q4-customer-research": [
    {
      id: "q4-q1",
      difficulty: "easy",
      question: "How many enterprise interviews were synthesized in the Q4 Customer Research report?",
      options: ["12 interviews", "24 interviews", "34 interviews", "50 interviews"],
      correctIndex: 2,
      explanation: "The synthesis consolidates qualitative and quantitative findings from 34 enterprise customer interviews.",
      citation: "Page 1, Overview",
    },
    {
      id: "q4-q2",
      difficulty: "medium",
      question: "Which capability was ranked #1 for building user trust prior to team-wide adoption?",
      options: [
        "Dark mode color themes",
        "Verifiable inline page citations",
        "CSV export of user profiles",
        "Voice-to-text dictation",
      ],
      correctIndex: 1,
      explanation: "Enterprise analysts ranked clickable page-level source citations as the top requirement to verify AI answers.",
      citation: "Page 3, Findings",
    },
    {
      id: "q4-q3",
      difficulty: "medium",
      question: "By how much did automated onboarding briefs reduce new-hire ramp time in pilot teams?",
      options: ["15%", "25%", "35%", "50%"],
      correctIndex: 2,
      explanation: "Pilot teams reported a 35% reduction in ramp time when using generated summaries and practice MCQs.",
      citation: "Page 4, Pilot Impact",
    },
  ],
  "clinical-trial-summary": [
    {
      id: "clin-q1",
      difficulty: "easy",
      question: "How many adult participants were enrolled in the Phase II clinical trial?",
      options: ["120", "180", "240", "360"],
      correctIndex: 2,
      explanation: "The study enrolled 240 adult participants randomized 1:1 across 6 clinical sites.",
      citation: "Section 1, Protocol",
    },
    {
      id: "clin-q2",
      difficulty: "medium",
      question: "At which week was the primary biomarker stabilization endpoint measured?",
      options: ["Week 2", "Week 4", "Week 8", "Week 16"],
      correctIndex: 2,
      explanation: "Primary biomarker stabilization was evaluated at Week 8 with follow-up continuing through Week 12.",
      citation: "Section 3, Results",
    },
  ],
  "onboarding-knowledge-base": [
    {
      id: "onb-q1",
      difficulty: "easy",
      question: "Which environment variable configures the backend base URL in the React frontend?",
      options: ["REACT_APP_BACKEND", "VITE_API_URL", "NEXT_PUBLIC_API", "API_ENDPOINT"],
      correctIndex: 1,
      explanation: "api.js reads import.meta.env.VITE_API_URL to target the FastAPI backend.",
      citation: "Section 1, Setup",
    },
    {
      id: "onb-q2",
      difficulty: "medium",
      question: "Which stack powers the vector similarity storage in IntelliDocs?",
      options: [
        "MongoDB Atlas",
        "Redis Stack",
        "Supabase PostgreSQL + pgvector",
        "SQLite FTS5",
      ],
      correctIndex: 2,
      explanation: "IntelliDocs uses Supabase PostgreSQL with pgvector for dense vector storage and similarity search.",
      citation: "Section 2, Architecture",
    },
  ],
};

export function getSummaryForDocument(doc) {
  if (!doc) return null;
  if (DOCUMENT_SUMMARIES[doc.id]) {
    return DOCUMENT_SUMMARIES[doc.id];
  }
  return {
    executive: `${doc.name} (${doc.type}, ${doc.size}) has been indexed into semantic vector chunks. It covers core domain terminology, structured procedures, and key reference tables ready for citation-backed Q&A.`,
    bullets: [
      `Document "${doc.name}" parsed and normalized (${doc.size}).`,
      "Key concepts extracted and indexed for top-K cosine similarity retrieval.",
      "Ready for grounded AI Chat, interactive summaries, and MCQ quiz generation.",
    ],
    sections: [
      {
        heading: "1. Document Overview",
        body: `Primary themes and structural hierarchy extracted from ${doc.name}.`,
        citation: "Page 1, Introduction",
      },
      {
        heading: "2. Core Analysis & Takeaways",
        body: "High-density passages ranked by semantic centrality across indexed chunks.",
        citation: "Page 3, Core Section",
      },
    ],
    concepts: [doc.type, "Vector Indexing", "Key Takeaways", "Source Citations"],
    readingTime: "3 min read",
    chunksAnalyzed: 18,
  };
}

export function getMcqsForDocument(doc, count = 5, difficulty = "all") {
  if (!doc) return [];
  const base =
    DOCUMENT_MCQS[doc.id] ?? [
      {
        id: `${doc.id}-q1`,
        difficulty: "easy",
        question: `What file format is "${doc.name}" indexed from in your IntelliDocs library?`,
        options: [doc.type, "CSV", "PPTX", "HTML"],
        correctIndex: 0,
        explanation: `${doc.name} is registered in your workspace as a ${doc.type} document (${doc.size}).`,
        citation: "Document Metadata",
      },
      {
        id: `${doc.id}-q2`,
        difficulty: "medium",
        question: "How does IntelliDocs retrieve relevant passages from this document during Q&A?",
        options: [
          "By converting queries into embeddings and performing vector similarity search",
          "By scanning only the first line of the file",
          "By sending unindexed binary data directly to the browser",
          "By sorting lines alphabetically",
        ],
        correctIndex: 0,
        explanation: "IntelliDocs embeds document chunks and user queries to perform semantic vector similarity retrieval with source citations.",
        citation: "RAG Pipeline Overview",
      },
      {
        id: `${doc.id}-q3`,
        difficulty: "hard",
        question: "Why are overlapping text chunks used when indexing documents like this one?",
        options: [
          "To double storage consumption intentionally",
          "To preserve context across chunk boundaries for higher retrieval recall",
          "To remove punctuation from headings",
          "To disable citation tracking",
        ],
        correctIndex: 1,
        explanation: "Chunk overlap prevents sentences and ideas split at boundaries from losing semantic context.",
        citation: "Chunking Best Practices",
      },
    ];

  const filtered =
    difficulty === "all"
      ? base
      : base.filter((item) => item.difficulty === difficulty);
  const pool = filtered.length > 0 ? filtered : base;

  const result = [];
  for (let i = 0; i < Math.min(count, Math.max(pool.length, 3)); i += 1) {
    const item = pool[i % pool.length];
    result.push({
      ...item,
      id: `${item.id}-${i}`,
    });
  }
  return result;
}
