from rag.embeddings import embed_query
from rag.vector_store import search_similar_chunks


USER_ID = "user_3NbR42X91HLNRgmc0wRMVfuV3be"

QUERY = "What is this document about?"


def test_retrieval():

    # 1. Convert question into an embedding
    query_embedding = embed_query(QUERY)

    print(f"\nQuery: {QUERY}")
    print(f"Query embedding dimensions: {len(query_embedding)}")

    # 2. Search for similar chunks
    results = search_similar_chunks(
        query_embedding=query_embedding,
        user_id=USER_ID,
        match_count=5,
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