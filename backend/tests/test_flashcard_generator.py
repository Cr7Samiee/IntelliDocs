import json

import pytest

from rag import flashcard_generator
from rag.flashcard_generator import generate_flashcards
from rag.models import InvalidModelError, ModelGenerationError

SOURCE_TEXT = (
    "A system call is the programmatic way a program requests "
    "a service from the kernel of the operating system."
)
VALID_PAYLOAD = {
    "cards": [
        {
            "front": "What is a system call?",
            "back": "A program's request for a kernel service.",
            "explanation": "The source defines how programs request services.",
            "evidence": SOURCE_TEXT,
            "source_chunk_index": 7,
        }
    ]
}


class FakeLLM:
    def __init__(self, content):
        self.content = content
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)
        return type("Response", (), {"content": self.content})()


CHUNKS = [{"chunk_index": 7, "content": SOURCE_TEXT}]


@pytest.mark.parametrize("model_id", ["llama3.1:8b", "qwen3:4b"])
def test_generation_uses_both_allowlisted_models(monkeypatch, model_id):
    fake_llm = FakeLLM(json.dumps(VALID_PAYLOAD))
    requested_models = []

    def fake_get_llm(requested_model_id):
        requested_models.append(requested_model_id)
        return fake_llm

    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        fake_get_llm,
    )

    result = generate_flashcards(
        chunks=CHUNKS,
        count=1,
        model_id=model_id,
    )

    assert requested_models == [model_id]
    assert result["model"] == model_id
    assert result["total_cards"] == 1
    assert result["cards"][0]["source_chunk_index"] == 7
    assert result["cards"][0]["position"] == 0
    assert len(fake_llm.prompts) == 1
    assert SOURCE_TEXT in fake_llm.prompts[0]


def test_generation_rejects_non_allowlisted_model_before_llm(monkeypatch):
    called = []

    def fake_get_llm(model_id):
        called.append(model_id)
        return FakeLLM(json.dumps(VALID_PAYLOAD))

    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        fake_get_llm,
    )

    with pytest.raises(InvalidModelError):
        generate_flashcards(
            chunks=CHUNKS,
            count=1,
            model_id="gpt-4o",
        )

    assert called == []


def test_generation_rejects_out_of_range_count():
    with pytest.raises(ValueError):
        generate_flashcards(chunks=CHUNKS, count=0)

    with pytest.raises(ValueError):
        generate_flashcards(chunks=CHUNKS, count=31)


def test_generation_rejects_evidence_not_in_source(monkeypatch):
    bad_payload = {
        "cards": [
            {
                **VALID_PAYLOAD["cards"][0],
                "evidence": "This sentence is not in the document.",
            }
        ]
    }
    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        lambda model_id: FakeLLM(json.dumps(bad_payload)),
    )
    monkeypatch.setattr(flashcard_generator, "MAX_RETRIES", 1)

    with pytest.raises(ModelGenerationError):
        generate_flashcards(chunks=CHUNKS, count=1, model_id="qwen3:4b")


def test_generation_cancel_check_stops_before_model_call(monkeypatch):
    fake_llm = FakeLLM(json.dumps(VALID_PAYLOAD))
    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        lambda model_id: fake_llm,
    )

    with pytest.raises(flashcard_generator.FlashcardGenerationCancelled):
        generate_flashcards(
            chunks=CHUNKS,
            count=1,
            model_id="qwen3:4b",
            cancel_check=lambda: True,
        )

    assert fake_llm.prompts == []


def test_evidence_grounding_tolerates_pdf_punctuation_spacing():
    source = "wait is a built-in command of Linux that waits for completing any running process. It is used with a particular process id ."
    evidence = "wait is a built-in command of Linux that waits for completing any running process. It is used with a particular process id."

    assert flashcard_generator._evidence_is_grounded(evidence, source)


def test_evidence_grounding_accepts_verbatim_sentences_spliced_from_same_chunk():
    source = (
        "• wait3() and wait4():- The wait3() and wait4() system call "
        "performs the similar task to waitpid(). "
        "• The core difference between them is the resource usage information. "
        "Both returns PID of the child on success , or -1 on error."
    )
    evidence = (
        "wait3() and wait4() system call performs the similar task to "
        "waitpid(). Both returns PID of the child on success, or -1 on error."
    )

    assert flashcard_generator._evidence_is_grounded(evidence, source)


def test_evidence_grounding_rejects_any_non_source_sentence_segment():
    source = (
        "wait3() and wait4() performs a similar task to waitpid(). "
        "Both return the child PID on success."
    )
    evidence = (
        "wait3() and wait4() performs a similar task to waitpid(). "
        "This invented sentence is not in the document."
    )

    assert not flashcard_generator._evidence_is_grounded(evidence, source)


def test_generation_accepts_evidence_with_normalized_punctuation(monkeypatch):
    source = (
        "wait is a built-in command of Linux that waits for "
        "completing any running process. It is used with a "
        "particular process id ."
    )
    payload = {
        "cards": [
            {
                "front": "What is the wait command?",
                "back": "A Linux built-in that waits for running processes.",
                "explanation": "It waits for a process to finish.",
                "evidence": (
                    "wait is a built-in command of Linux that waits for "
                    "completing any running process. It is used with a "
                    "particular process id."
                ),
                "source_chunk_index": 3,
            }
        ]
    }
    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        lambda model_id: FakeLLM(json.dumps(payload)),
    )

    result = generate_flashcards(
        chunks=[{"chunk_index": 3, "content": source}],
        count=1,
        model_id="qwen3:4b",
    )

    assert result["total_cards"] == 1
    assert result["cards"][0]["source_chunk_index"] == 3
