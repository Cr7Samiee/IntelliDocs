import pytest

from rag import summary_generator
from rag.models import ModelGenerationError
from rag.summary_generator import SummaryGenerationCancelled


class FakeLLM:
    def __init__(self, responder=None):
        self.responder = responder
        self.prompts = []

    def invoke(self, prompt):
        self.prompts.append(prompt)

        if self.responder:
            content = self.responder(prompt, len(self.prompts))
        else:
            content = f"Summary {len(self.prompts)}"

        return type("Response", (), {"content": content})()


def test_summary_uses_selected_model_and_format(monkeypatch):
    def respond(prompt, call_number):
        if "Condense" in prompt or "Merge the following" in prompt:
            return "Condensed"
        if "Your requested format is" in prompt:
            return "Final summary body"
        return "Section detail"

    fake_llm = FakeLLM(responder=respond)
    requested = []

    def fake_get_llm(model_id):
        requested.append(model_id)
        return fake_llm

    monkeypatch.setattr(summary_generator, "get_llm", fake_get_llm)

    result = summary_generator.generate_document_summary(
        chunks=["Document text"],
        summary_format="bullets",
        model_id="qwen3:4b",
    )

    assert requested == ["qwen3:4b"]
    assert result["model"] == "qwen3:4b"
    assert result["format"] == "bullets"
    assert result["summary"] == "Final summary body"
    assert result["total_chunks"] == 1
    assert result["processed_chunks"] == 1
    assert "Key Takeaways summary" in fake_llm.prompts[-1]
    assert 'Your requested format is "bullets"' in fake_llm.prompts[-1]


@pytest.mark.parametrize("summary_format", ["executive", "bullets", "detailed"])
def test_summary_includes_format_specific_instructions(
    monkeypatch, summary_format
):
    fake_llm = FakeLLM()
    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: fake_llm,
    )

    summary_generator.generate_document_summary(
        chunks=["Chunk text"],
        summary_format=summary_format,
        model_id="llama3.1:8b",
    )

    final_prompt = fake_llm.prompts[-1]
    assert summary_format in final_prompt
    assert f'Your requested format is "{summary_format}"' in final_prompt


def test_each_summary_format_prompt_is_distinct(monkeypatch):
    prompts = {}

    for summary_format in ("executive", "bullets", "detailed"):
        fake_llm = FakeLLM()
        monkeypatch.setattr(
            summary_generator,
            "get_llm",
            lambda model_id, llm=fake_llm: llm,
        )

        summary_generator.generate_document_summary(
            chunks=["Chunk text"],
            summary_format=summary_format,
            model_id="llama3.1:8b",
        )

        prompts[summary_format] = fake_llm.prompts[-1]

    assert "concise high-level executive overview" in prompts["executive"]
    assert "Key Takeaways summary" in prompts["bullets"]
    assert "comprehensive section-by-section breakdown" in prompts["detailed"]
    assert len(set(prompts.values())) == 3


def test_long_section_summaries_are_condensed_before_final_prompt(
    monkeypatch,
):
    monkeypatch.setattr(
        summary_generator,
        "SUMMARY_CONTEXT_CHAR_BUDGET",
        500,
    )

    def respond(prompt, call_number):
        if "Summarize the following document section" in prompt:
            return "Section summary " + ("detail " * 30)
        if "Merge the following document section summaries" in prompt:
            return "Condensed group " + ("fact " * 15)
        return "Final executive summary"

    fake_llm = FakeLLM(responder=respond)
    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: fake_llm,
    )

    chunks = ["A" * 400, "B" * 400, "C" * 400]

    result = summary_generator.generate_document_summary(
        chunks=chunks,
        summary_format="executive",
        model_id="llama3.1:8b",
    )

    assert result["summary"] == "Final executive summary"
    condense_prompts = [
        prompt
        for prompt in fake_llm.prompts
        if "Merge the following document section summaries" in prompt
    ]
    assert len(condense_prompts) >= 1

    final_prompt = fake_llm.prompts[-1]
    assert len(final_prompt) < 4000
    assert "Condensed group" in final_prompt
    assert 'Your requested format is "executive"' in final_prompt


def test_invalid_summary_format_is_rejected_before_model_call(monkeypatch):
    called = []
    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: called.append(model_id),
    )

    with pytest.raises(ValueError):
        summary_generator.generate_document_summary(
            chunks=["text"],
            summary_format="invalid",
        )

    assert called == []


def test_summary_failure_is_wrapped_without_leaking_details(monkeypatch):
    class FailingLLM:
        def invoke(self, prompt):
            raise RuntimeError("secret internal failure")

    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: FailingLLM(),
    )

    with pytest.raises(ModelGenerationError) as exc_info:
        summary_generator.generate_document_summary(
            chunks=["text"],
            summary_format="executive",
        )

    assert "secret internal failure" not in str(exc_info.value)


def test_cancelled_summary_does_not_call_model(monkeypatch):
    fake_llm = FakeLLM()
    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: fake_llm,
    )

    with pytest.raises(SummaryGenerationCancelled):
        summary_generator.generate_document_summary(
            chunks=["Document text"],
            summary_format="executive",
            cancel_check=lambda: True,
        )

    assert fake_llm.prompts == []


def test_cancelled_summary_stops_between_chunks(monkeypatch):
    cancelled = {"value": False}

    def respond(prompt, call_number):
        cancelled["value"] = True
        return "First section summary"

    fake_llm = FakeLLM(responder=respond)
    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: fake_llm,
    )

    with pytest.raises(SummaryGenerationCancelled):
        summary_generator.generate_document_summary(
            chunks=["First chunk", "Second chunk"],
            summary_format="executive",
            cancel_check=lambda: cancelled["value"],
        )

    assert len(fake_llm.prompts) == 1


def test_small_chunks_are_batched_within_context_budget(monkeypatch):
    monkeypatch.setattr(
        summary_generator,
        "SUMMARY_CONTEXT_CHAR_BUDGET",
        500,
    )

    fake_llm = FakeLLM()
    monkeypatch.setattr(
        summary_generator,
        "get_llm",
        lambda model_id: fake_llm,
    )

    chunks = ["Chunk 1 text", "Chunk 2 text", "Chunk 3 text", "Chunk 4 text"]

    result = summary_generator.generate_document_summary(
        chunks=chunks,
        summary_format="executive",
        model_id="qwen3:4b",
    )

    # All 4 small chunks fit into 1 batch + 1 final summary call = 2 calls total.
    assert len(fake_llm.prompts) == 2
    assert result["total_chunks"] == 4
    assert result["processed_chunks"] == 4
