
from rag.loader import load_document
from rag.chunker import chunk_documents
from rag.embeddings import embed_documents


def test_embeddings():
    # 1. Load the sample PDF
    documents = load_document("tests/sample.pdf")

    # 2. Split the documents into chunks
    chunks = chunk_documents(
        documents,
        chunk_size=200,
        chunk_overlap=40,
    )

    # 3. Extract text from each chunk
    texts = [chunk.page_content for chunk in chunks]

    # 4. Convert chunks into embedding vectors
    embeddings = embed_documents(texts)

    # 5. Display and verify results
    print(f"\nTotal chunks: {len(chunks)}")
    print(f"Total embedding vectors: {len(embeddings)}")

    for index, embedding in enumerate(embeddings):
        print(f"\nChunk {index + 1}")
        print(f"Vector dimensions: {len(embedding)}")
        print(f"First 5 values: {embedding[:5]}")

        assert len(embedding) == 768, "Incorrect embedding dimensions!"

    assert len(embeddings) == len(chunks)

    print("\nEmbedding test passed!")


if __name__ == "__main__":
    test_embeddings()
