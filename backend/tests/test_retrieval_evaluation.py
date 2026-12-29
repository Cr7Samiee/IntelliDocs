
from ranx import Qrels, Run, evaluate

from rag.embeddings import embed_query
from rag.vector_store import search_similar_chunks


USER_ID = "user_3NbV42A2pp2feIdGV49R2bTLvG4"
DOCUMENT_ID = "e45a5ec1-d69e-436c-b09d-3f9561762da4"

K = 5

questions = {
    "q1": "What is machine learning?",
    "q2": "How does the K-nearest neighbors algorithm work?",
    "q3": "What is the purpose of backpropagation?",
    "q4": "How do decision trees work?",
    "q5": "What is reinforcement learning?",
    "q6": "What is Principal Component Analysis?",
}

# Ground truth: REPLACE these example labels
# with chunks you have independently verified.
qrels_dict = {
    "q1": {"chunk_6": 1, "chunk_7": 1},
    "q2": {"chunk_49": 1},
    "q3": {"chunk_60": 1},
    "q4": {"chunk_94": 1, "chunk_96": 1},
    "q5": {"chunk_136": 1, "chunk_137": 1},
    "q6": {"chunk_129": 1, "chunk_131": 1},
}

# Actual retrieval results
run_dict = {}

for query_id, question in questions.items():

    query_embedding = embed_query(question)

    results = search_similar_chunks(
        query_embedding=query_embedding,
        user_id=USER_ID,
        match_count=K,
        document_id=DOCUMENT_ID,
    )

    run_dict[query_id] = {
        f"chunk_{result['chunk_index']}": result["similarity"]
        for result in results
    }

# Create ranx objects
qrels = Qrels(qrels_dict)
run = Run(run_dict)

# Calculate evaluation metrics
metrics = [
    "precision@5",
    "recall@5",
    "f1@5",
    "mrr@5",
    "hit_rate@5",
]

scores = evaluate(qrels, run, metrics)

print("\n========== RETRIEVAL EVALUATION ==========")

for metric, score in scores.items():
    print(f"{metric}: {score:.4f}")

print("\nEvaluation completed!")
