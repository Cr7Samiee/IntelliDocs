
from rag.embeddings import embed_query
from rag.vector_store import search_similar_chunks


USER_ID = "user_3NbV42A2pp2feIdGV49R2bTLvG4"

# New research paper's UUID from Supabase
DOCUMENT_ID = "e45a5ec1-d69e-436c-b09d-3f9561762da4"

QUERY = "What is machine learning and which algorithms are discussed in this research paper?"


def test_retrieval():

    # 1. Convert question into an embedding
    query_embedding = embed_query(QUERY)

    print(f"\nQuery: {QUERY}")
    print(f"Query embedding dimensions: {len(query_embedding)}")

    # 2. Search within our new document
    results = search_similar_chunks(
        query_embedding=query_embedding,
        user_id=USER_ID,
        match_count=5,
        document_id=DOCUMENT_ID,
    )

    # 3. Display retrieved results
    print(f"\nRetrieved chunks: {len(results)}")

    for index, result in enumerate(results, start=1):
        print(f"\n--- Result {index} ---")
        print(f"Similarity: {result['similarity']:.4f}")
        print(f"Chunk index: {result['chunk_index']}")
        print(f"Content: {result['content']}")

    assert results, "No relevant chunks were retrieved."

    print("\nRetrieval test passed!")


if __name__ == "__main__":
    test_retrieval()
