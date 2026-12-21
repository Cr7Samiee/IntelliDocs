
from pathlib import Path

from docx import Document as DocxDocument
from langchain_core.documents import Document
from pypdf import PdfReader


SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".txt", ".md"}


def load_document(file_path: str | Path) -> list[Document]:
    """
    Load a document and return LangChain Document objects.
    """

    path = Path(file_path)

    if not path.exists() or not path.is_file():
        raise FileNotFoundError("Document does not exist.")

    extension = path.suffix.lower()

    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(f"Unsupported file format: {extension}")

    metadata = {
        "source": str(path.resolve()),
        "filename": path.name,
        "file_type": extension.lstrip("."),
    }

    if extension == ".pdf":
        documents = _load_pdf(path, metadata)

    elif extension == ".docx":
        documents = _load_docx(path, metadata)

    else:
        text = path.read_text(encoding="utf-8-sig").strip()

        documents = [
            Document(page_content=text, metadata=metadata)
        ] if text else []

    if not documents:
        raise ValueError(
            "No readable text found. "
            "The document may be empty or require OCR."
        )

    return documents


def _load_pdf(path: Path, metadata: dict) -> list[Document]:
    reader = PdfReader(str(path))
    documents = []

    for page_number, page in enumerate(reader.pages, start=1):
        text = page.extract_text() or ""

        if text.strip():
            documents.append(
                Document(
                    page_content=text.strip(),
                    metadata={
                        **metadata,
                        "page": page_number,
                    },
                )
            )

    return documents


def _load_docx(path: Path, metadata: dict) -> list[Document]:
    docx = DocxDocument(str(path))
    extracted_content = []

    for paragraph in docx.paragraphs:
        if paragraph.text.strip():
            extracted_content.append(paragraph.text.strip())

    for table in docx.tables:
        for row in table.rows:
            cells = [
                cell.text.strip()
                for cell in row.cells
                if cell.text.strip()
            ]

            if cells:
                extracted_content.append(" | ".join(cells))

    text = "\n\n".join(extracted_content)

    if not text.strip():
        return []

    return [
        Document(
            page_content=text,
            metadata=metadata,
        )
    ]
