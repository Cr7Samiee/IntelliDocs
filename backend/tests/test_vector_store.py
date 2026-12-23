
from rag.loader import load_document
from rag.chunker import chunk_documents
from rag.embeddings import embed_documents
from rag.vector_store import store_document_chunks


DOCUMENT_ID = "e45a5ec1-d69e-436c-b09d-3f9561762da4"


def test_vector_storage():
    # 1. Load PDF
    documents = load_document("tests/sample.pdf")

    # 2. Create chunks
    chunks = chunk_documents(
        documents,
        chunk_size=200,
        chunk_overlap=40,
    )

    # 3. Generate embeddings
    texts = [chunk.page_content for chunk in chunks]
    embeddings = embed_documents(texts)

    # 4. Store chunks and embeddings
    stored_count = store_document_chunks(
        DOCUMENT_ID,
        chunks,
        embeddings,
    )

    print(f"\nChunks created: {len(chunks)}")
    print(f"Embeddings generated: {len(embeddings)}")
    print(f"Records stored in Supabase: {stored_count}")

    assert stored_count == len(chunks)

    print("\nVector storage test passed!")


if __name__ == "__main__":
    test_vector_storage()
