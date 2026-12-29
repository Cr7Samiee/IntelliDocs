from functools import lru_cache

from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter


# Matches the configuration used by the RAGAS evaluation runs.
CHUNK_SIZE = 200
CHUNK_OVERLAP = 40

SEPARATORS = ["\n\n", "\n", " ", ""]


@lru_cache(maxsize=8)
def _get_text_splitter(
    chunk_size: int,
    chunk_overlap: int,
) -> RecursiveCharacterTextSplitter:
    """Reuse splitter instances for repeated ingestion calls."""

    return RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        separators=SEPARATORS,
    )


def chunk_documents(
    documents: list[Document],
    chunk_size: int = CHUNK_SIZE,
    chunk_overlap: int = CHUNK_OVERLAP,
) -> list[Document]:
    """
    Split LangChain Document objects into smaller chunks.

    Preserves document ordering and metadata, and skips empty documents/pages.
    """

    if not documents:
        raise ValueError("No documents provided for chunking.")

    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than zero.")

    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError(
            "chunk_overlap must be non-negative and smaller than chunk_size."
        )

    texts = []
    metadatas = []

    for document in documents:
        content = document.page_content

        if not content or not content.strip():
            continue

        texts.append(content)
        metadatas.append(document.metadata)

    if not texts:
        return []

    splitter = _get_text_splitter(chunk_size, chunk_overlap)

    # create_documents avoids the extra text/metadata copies split_documents
    # performs before delegating to the same method.
    return splitter.create_documents(
        texts,
        metadatas=metadatas,
    )
