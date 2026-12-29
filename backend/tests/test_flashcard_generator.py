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


def test_evidence_grounding_handles_bullets_curly_quotes_and_line_breaks():
    source = (
        "• K-Means clustering’s goal is to partition obser-\n"
        "vations into K distinct clusters."
    )
    evidence = (
        "K-Means clustering's goal is to partition observations "
        "into K distinct clusters."
    )

    assert flashcard_generator._evidence_is_grounded(evidence, source)


def test_generation_resolves_mismatched_source_chunk_index(monkeypatch):
    chunks = [
        {"chunk_index": 26, "content": "Unrelated chunk text."},
        {
            "chunk_index": 27,
            "content": "Unsupervised learning discovers hidden patterns.",
        },
    ]
    payload = {
        "cards": [
            {
                "front": "What does unsupervised learning do?",
                "back": "It discovers hidden patterns.",
                "explanation": "The source states it finds hidden patterns.",
                "evidence": "Unsupervised learning discovers hidden patterns.",
                "source_chunk_index": 26,
            }
        ]
    }
    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        lambda model_id: FakeLLM(json.dumps(payload)),
    )

    result = generate_flashcards(
        chunks=chunks,
        count=1,
        model_id="llama3.1:8b",
    )

    assert result["total_cards"] == 1
    assert result["cards"][0]["source_chunk_index"] == 27


def test_generation_accumulates_cards_across_retries(monkeypatch):
    chunks = [
        {
            "chunk_index": 1,
            "content": (
                "K-Means partitions data into K clusters. "
                "Each cluster has a centroid."
            ),
        },
        {
            "chunk_index": 2,
            "content": (
                "Within-cluster variation measures how much "
                "observations differ."
            ),
        },
    ]
    responses = [
        json.dumps(
            {
                "cards": [
                    {
                        "front": "What does K-Means do?",
                        "back": "It partitions data into K clusters.",
                        "explanation": "K-Means groups data.",
                        "evidence": "K-Means partitions data into K clusters.",
                        "source_chunk_index": 1,
                    },
                    {
                        "front": "Bad card",
                        "back": "Bad",
                        "explanation": "Bad",
                        "evidence": "Not in source at all.",
                        "source_chunk_index": 2,
                    },
                ]
            }
        ),
        json.dumps(
            {
                "cards": [
                    {
                        "front": "What does within-cluster variation measure?",
                        "back": "How much observations differ.",
                        "explanation": "It measures cluster spread.",
                        "evidence": (
                            "Within-cluster variation measures how much "
                            "observations differ."
                        ),
                        "source_chunk_index": 2,
                    }
                ]
            }
        ),
    ]

    class SequencedLLM:
        def __init__(self):
            self.prompts = []

        def invoke(self, prompt):
            self.prompts.append(prompt)
            content = responses.pop(0)
            return type("Response", (), {"content": content})()

    seq_llm = SequencedLLM()
    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        lambda model_id: seq_llm,
    )

    result = generate_flashcards(
        chunks=chunks,
        count=2,
        model_id="llama3.1:8b",
    )

    assert result["total_cards"] == 2
    assert [card["position"] for card in result["cards"]] == [0, 1]
    assert "What does K-Means do?" in seq_llm.prompts[1]


def test_generation_returns_partial_valid_cards_if_still_short(monkeypatch):
    chunks = [
        {
            "chunk_index": 1,
            "content": "K-Means partitions data into K clusters.",
        }
    ]
    payload = {
        "cards": [
            {
                "front": "What does K-Means do?",
                "back": "It partitions data into K clusters.",
                "explanation": "K-Means groups data.",
                "evidence": "K-Means partitions data into K clusters.",
                "source_chunk_index": 1,
            },
            {
                "front": "Invalid card",
                "back": "Invalid",
                "explanation": "Invalid",
                "evidence": "Completely fabricated sentence.",
                "source_chunk_index": 1,
            },
        ]
    }
    monkeypatch.setattr(
        flashcard_generator,
        "_get_flashcard_llm",
        lambda model_id: FakeLLM(json.dumps(payload)),
    )
    monkeypatch.setattr(flashcard_generator, "MAX_RETRIES", 1)

    result = generate_flashcards(
        chunks=chunks,
        count=2,
        model_id="llama3.1:8b",
    )

    assert result["total_cards"] == 1
    assert result["cards"][0]["front"] == "What does K-Means do?"
