
from pathlib import Path

from rag.loader import load_document


test_file = Path("tests/sample.txt")
test_file.parent.mkdir(parents=True, exist_ok=True)

test_file.write_text(
    "IntelliDocs is an AI-powered document assistant. "
    "It uses Retrieval-Augmented Generation.",
    encoding="utf-8",
)

try:
    documents = load_document(test_file)

    print("\n--- LOADED DOCUMENT ---")

    for document in documents:
        print("Content:", document.page_content)
        print("Metadata:", document.metadata)

    assert len(documents) == 1
    assert "IntelliDocs" in documents[0].page_content
    assert documents[0].metadata["file_type"] == "txt"

    print("\nLangChain loader test passed!")

finally:
    test_file.unlink(missing_ok=True)
