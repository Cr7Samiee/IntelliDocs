from pathlib import Path

import pytest
from pypdf import PdfReader, PdfWriter

from rag import loader


SAMPLE_PDF = Path(__file__).with_name("sample.pdf")


def test_scanned_pdf_page_falls_back_to_local_ocr(tmp_path, monkeypatch):
    scanned_pdf = tmp_path / "scanned.pdf"
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    with scanned_pdf.open("wb") as file_handle:
        writer.write(file_handle)

    calls = []

    def fake_ocr(path, page_index):
        calls.append((Path(path), page_index))
        return "Recognized scanned page text."

    monkeypatch.setattr(loader, "_ocr_pdf_page", fake_ocr)

    documents = loader.load_document(scanned_pdf)

    assert calls == [(scanned_pdf, 0)]
    assert len(documents) == 1
    assert documents[0].page_content == "Recognized scanned page text."
    assert documents[0].metadata["page"] == 1
    assert documents[0].metadata["ocr"] is True


def test_text_pdf_pages_skip_ocr(tmp_path, monkeypatch):
    writer = PdfWriter()
    writer.add_page(PdfReader(str(SAMPLE_PDF)).pages[0])
    writer.add_blank_page(width=612, height=792)
    mixed_pdf = tmp_path / "mixed.pdf"
    with mixed_pdf.open("wb") as file_handle:
        writer.write(file_handle)

    calls = []

    def fake_ocr(path, page_index):
        calls.append(page_index)
        return "OCR text for the image-only page."

    monkeypatch.setattr(loader, "_ocr_pdf_page", fake_ocr)

    documents = loader.load_document(mixed_pdf)

    assert calls == [1]
    assert len(documents) == 2
    assert documents[0].metadata["page"] == 1
    assert "ocr" not in documents[0].metadata
    assert documents[1].metadata["page"] == 2
    assert documents[1].metadata["ocr"] is True
    assert documents[1].page_content == "OCR text for the image-only page."


def test_ocr_failure_on_blank_pdf_reports_no_readable_text(tmp_path, monkeypatch):
    blank_pdf = tmp_path / "blank.pdf"
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    with blank_pdf.open("wb") as file_handle:
        writer.write(file_handle)

    def failing_ocr(path, page_index):
        raise RuntimeError("OCR engine unavailable")

    monkeypatch.setattr(loader, "_ocr_pdf_page", failing_ocr)

    with pytest.raises(ValueError, match="No readable text"):
        loader.load_document(blank_pdf)


def test_ocr_engine_result_text_lines_are_joined(monkeypatch):
    class FakeBitmap:
        def to_pil(self):
            from PIL import Image

            return Image.new("RGB", (10, 10), "white")

        def close(self):
            pass

    class FakePage:
        def render(self, scale):
            return FakeBitmap()

        def close(self):
            pass

    class FakeDocument:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            pass

        def __getitem__(self, index):
            return FakePage()

    fake_pdfium = type(
        "FakePdfium",
        (),
        {"PdfDocument": lambda path: FakeDocument()},
    )

    class FakeResult:
        txts = (" First line ", "", "Second line")

    monkeypatch.setitem(
        __import__("sys").modules,
        "pypdfium2",
        fake_pdfium,
    )
    monkeypatch.setattr(loader, "_get_ocr_engine", lambda: lambda image: FakeResult())

    result = loader._ocr_pdf_page(Path("dummy.pdf"), 0)

    assert result == "First line\nSecond line"


def test_nul_only_or_failing_extract_text_falls_back_to_ocr(tmp_path, monkeypatch):
    pdf_path = tmp_path / "weird.pdf"
    writer = PdfWriter()
    writer.add_blank_page(width=612, height=792)
    writer.add_blank_page(width=612, height=792)
    with pdf_path.open("wb") as file_handle:
        writer.write(file_handle)

    class NulPage:
        def extract_text(self):
            return "\x00\x00  "

    class BrokenPage:
        def extract_text(self):
            raise RuntimeError("corrupt text stream")

    class FakeReader:
        def __init__(self, path):
            self.pages = [NulPage(), BrokenPage()]

    monkeypatch.setattr(loader, "PdfReader", FakeReader)
    monkeypatch.setattr(
        loader,
        "_ocr_pdf_page",
        lambda path, page_index: f"OCR page {page_index + 1}",
    )

    documents = loader.load_document(pdf_path)

    assert [doc.page_content for doc in documents] == [
        "OCR page 1",
        "OCR page 2",
    ]
    assert all(doc.metadata.get("ocr") is True for doc in documents)
