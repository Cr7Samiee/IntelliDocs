
from pathlib import Path

from docx import Document as DocxDocument
from langchain_core.documents import Document
from pptx import Presentation
from pypdf import PdfReader


SUPPORTED_EXTENSIONS = {".pdf", ".docx", ".pptx", ".txt", ".md"}


def _sanitize_text(text: str) -> str:
    """Remove characters PostgreSQL text columns cannot store (NUL bytes)."""
    return text.replace("\x00", "")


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

    elif extension == ".pptx":
        documents = _load_pptx(path, metadata)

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

    cleaned_documents = []
    for document in documents:
        content = _sanitize_text(document.page_content).strip()
        if content:
            cleaned_documents.append(
                Document(
                    page_content=content,
                    metadata=document.metadata,
                )
            )

    if not cleaned_documents:
        raise ValueError(
            "No readable text found. "
            "The document may be empty or require OCR."
        )

    return cleaned_documents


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


def _extract_pptx_shape_text(shape) -> list[str]:
    parts = []

    if getattr(shape, "has_text_frame", False):
        text = shape.text_frame.text.strip()
        if text:
            parts.append(text)

    if getattr(shape, "has_table", False):
        for row in shape.table.rows:
            cells = [
                cell.text.strip()
                for cell in row.cells
                if cell.text.strip()
            ]
            if cells:
                parts.append(" | ".join(cells))

    if hasattr(shape, "shapes"):
        for child_shape in shape.shapes:
            parts.extend(_extract_pptx_shape_text(child_shape))

    return parts


def _load_pptx(path: Path, metadata: dict) -> list[Document]:
    presentation = Presentation(str(path))
    documents = []

    for slide_number, slide in enumerate(presentation.slides, start=1):
        parts = []

        for shape in slide.shapes:
            parts.extend(_extract_pptx_shape_text(shape))

        if slide.has_notes_slide:
            notes = slide.notes_slide.notes_text_frame
            if notes is not None and notes.text.strip():
                parts.append(notes.text.strip())

        text = "\n\n".join(parts).strip()

        if text:
            documents.append(
                Document(
                    page_content=text,
                    metadata={
                        **metadata,
                        "page": slide_number,
                    },
                )
            )

    return documents
