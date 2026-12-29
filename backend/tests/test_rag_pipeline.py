
from rag.pipeline import ask_question


USER_ID = "user_3NbV42A2pp2feIdGV49R2bTLvG4"

DOCUMENT_ID = "e45a5ec1-d69e-436c-b09d-3f9561762da4"

QUESTION = "What is machine learning and which algorithms are discussed in this research paper?"


def test_rag_pipeline():

    result = ask_question(
        question=QUESTION,
        user_id=USER_ID,
        document_id=DOCUMENT_ID,
        match_count=5,
    )

    print("\n========== RAG GENERATED ANSWER ==========")

    print("\nQuestion:")
    print(QUESTION)

    print("\nGenerated Answer:")
    print(result["answer"])

    print("\n========== RETRIEVED SOURCES ==========")

    for index, source in enumerate(result["sources"], start=1):

        print(f"\n--- Source {index} ---")
        print(f"Chunk index: {source['chunk_index']}")
        print(f"Similarity: {source['similarity']:.4f}")
        print(f"Content: {source['content']}")

    assert result["answer"]
    assert result["sources"]

    print("\nRAG pipeline test passed!")


if __name__ == "__main__":
    test_rag_pipeline()
