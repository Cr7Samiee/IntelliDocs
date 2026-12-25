from pathlib import Path

from pptx import Presentation

from rag.loader import load_document


test_file = Path("tests/sample.pptx")
test_file.parent.mkdir(parents=True, exist_ok=True)

try:
    presentation = Presentation()
    slide_one = presentation.slides.add_slide(presentation.slide_layouts[1])
    slide_one.shapes.title.text = "IntelliDocs PowerPoint Test"
    slide_one.placeholders[1].text = (
        "IntelliDocs extracts text from PowerPoint slides "
        "for retrieval-augmented generation."
    )

    slide_two = presentation.slides.add_slide(presentation.slide_layouts[5])
    slide_two.shapes.title.text = "Second Slide"
    table = slide_two.shapes.add_table(
        2, 2, 100000, 200000, 4000000, 1000000
    ).table
    table.cell(0, 0).text = "Model"
    table.cell(0, 1).text = "Score"
    table.cell(1, 0).text = "RAG"
    table.cell(1, 1).text = "92%"

    presentation.save(test_file)

    documents = load_document(test_file)

    assert len(documents) == 2
    assert "IntelliDocs PowerPoint Test" in documents[0].page_content
    assert documents[0].metadata["file_type"] == "pptx"
    assert documents[0].metadata["page"] == 1
    assert "RAG | 92%" in documents[1].page_content
    assert documents[1].metadata["page"] == 2

    print("\nPPTX loader test passed!")
finally:
    test_file.unlink(missing_ok=True)
