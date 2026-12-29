
from pathlib import Path

from rag.loader import load_document
from rag.chunker import chunk_documents


# Load our sample PDF
pdf_file = Path("tests/sample.pdf")
documents = load_document(pdf_file)

# Split the loaded documents into chunks
chunks = chunk_documents(
    documents,
    chunk_size=200,
    chunk_overlap=40,
)

print(f"\nOriginal document pages: {len(documents)}")
print(f"Total chunks created: {len(chunks)}")

# Display each chunk
for index, chunk in enumerate(chunks, start=1):
    print(f"\n--- CHUNK {index} ---")
    print("Content:", chunk.page_content)
    print("Characters:", len(chunk.page_content))
    print("Metadata:", chunk.metadata)

# Basic checks
assert len(chunks) > 1

for chunk in chunks:
    assert len(chunk.page_content) <= 200
    assert chunk.metadata["filename"] == "sample.pdf"

print("\nChunker test passed!")
