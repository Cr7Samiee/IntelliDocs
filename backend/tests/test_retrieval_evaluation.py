
from ranx import Qrels, Run, evaluate

from rag.embeddings import embed_query
from rag.vector_store import search_similar_chunks


USER_ID = "user_3NbR42X91HLNRgmc0wRMVfuV3be"
K = 3

# Expected relevant chunks (ground truth)
qrels_dict = {
    "q1": {"chunk_0": 1},
    "q2": {"chunk_1": 1},
    "q3": {"chunk_2": 1},
}

# Our evaluation questions
questions = {
    "q1": "What is IntelliDocs?",
    "q2": "What does the document loader do?",
    "q3": "What are the next RAG stages?",
}

# Actual retrieval results
run_dict = {}

for query_id, question in questions.items():

    query_embedding = embed_query(question)

    results = search_similar_chunks(
        query_embedding=query_embedding,
        user_id=USER_ID,
        match_count=K,
    )

    run_dict[query_id] = {
        f"chunk_{result['chunk_index']}": result["similarity"]
        for result in results
    }

# Prepare evaluation objects
qrels = Qrels(qrels_dict)
run = Run(run_dict)

# Calculate metrics using ranx
metrics = [
    "precision@3",
    "recall@3",
    "f1@3",
    "mrr@3",
    "hit_rate@3",
]

scores = evaluate(qrels, run, metrics)

print("\n===== RETRIEVAL EVALUATION =====")

for metric, score in scores.items():
    print(f"{metric}: {score:.4f}")
