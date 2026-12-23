
from pathlib import Path

from rag.loader import load_document


pdf_file = Path("tests/sample.pdf")

documents = load_document(pdf_file)

print("\n--- PDF LOADED ---")

for document in documents:
    print("Content:", document.page_content)
    print("Metadata:", document.metadata)

assert len(documents) == 8
assert "Research on Machine Learning" in documents[0].page_content
assert documents[0].metadata["file_type"] == "pdf"
assert documents[0].metadata["page"] == 1

# Check page metadata for every extracted page
for index, document in enumerate(documents, start=1):
    assert document.metadata["page"] == index

print("\nPDF loader test passed!")