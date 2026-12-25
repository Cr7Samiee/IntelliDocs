import os

import httpx

from rag.llm import clear_llm_cache, get_llm
from rag.models import (
    DEFAULT_MODEL_ID,
    ModelError,
    ModelGenerationError,
    validate_model_id,
)


SUPPORTED_FORMATS = {"executive", "bullets", "detailed"}


class SummaryGenerationCancelled(Exception):
    """Raised when the client cancels an in-progress summary."""


# Keep prompts comfortably inside the model context window. Text beyond
# this budget is condensed in batches before the final summary is built.
SUMMARY_CONTEXT_CHAR_BUDGET = int(
    os.getenv("SUMMARY_CONTEXT_CHAR_BUDGET", "12000")
)


SUMMARY_INSTRUCTIONS = {
    "executive": """
Create a concise high-level executive overview of the entire document.

Required structure:
- Use "## Overview" for the document's purpose and subject.
- Use "## Main Purpose" for why the document exists.
- Use "## Key Findings" for the most important facts or results.
- Use "## Key Conclusions" for conclusions or recommendations.

Style:
- Keep it brief and high-level, around 150-300 words.
- Use short paragraphs or a few concise bullets per section.
- Focus on the big picture rather than section-by-section detail.
- Do not reproduce detailed explanations from every section.
""",

    "bullets": """
Create a Key Takeaways summary made primarily of bullet points.

Required structure:
- Start with a brief 1-2 sentence overview paragraph.
- Group the takeaways under 2-4 meaningful "## " headings.
- Use "- " bullet points for every takeaway, with one idea per bullet line.
- Include important facts, names, dates, figures and conclusions.

Style:
- Keep bullets concise and scannable.
- Do not write long paragraphs or a section-by-section breakdown.
- Avoid repeating the same point under multiple headings.
""",

    "detailed": """
Create a comprehensive section-by-section breakdown of the document.

Required structure:
- Follow the document's logical order from beginning to end.
- Use a "## " heading for each major section, topic or theme.
- Under every heading, explain the key details in short paragraphs and bullets.
- Preserve important names, dates, numbers, statistics, definitions, examples and recommendations.
- Cover the whole document, not just a few highlights.

Style:
- Be more detailed and comprehensive than an executive overview.
- Explain how the important findings fit together.
- Do not compress the document into a short high-level summary.
""",
}


def _check_cancelled(cancel_check) -> None:
    if cancel_check is not None and cancel_check():
        raise SummaryGenerationCancelled()


def _invoke_model(llm, prompt: str, cancel_check=None) -> str:
    _check_cancelled(cancel_check)

    for attempt in range(2):
        try:
            response = llm.invoke(prompt)
            _check_cancelled(cancel_check)
            content = str(response.content or "").strip()

            if not content:
                raise ModelGenerationError(
                    "The AI model returned an empty summary."
                )

            return content

        except SummaryGenerationCancelled:
            raise

        except ModelError:
            raise

        except (httpx.RemoteProtocolError, httpx.ReadError) as error:
            # Cached ChatOllama httpx pools can hold stale keep-alive sockets
            # after Ollama closes an idle connection; reset and retry once.
            model_id = getattr(llm, "model", None)
            if attempt == 0 and isinstance(model_id, str) and model_id:
                clear_llm_cache()
                llm = get_llm(model_id)
                continue

            raise ModelGenerationError(
                "The AI model failed to generate the summary."
            ) from error

        except Exception as error:
            raise ModelGenerationError(
                "The AI model failed to generate the summary."
            ) from error


def _summarize_chunk(llm, chunk: str, index: int, cancel_check=None) -> str:
    prompt = f"""
You are IntelliDocs, an accurate document summarization assistant.

Summarize the following document section.

Rules:
- Preserve important facts, names, dates and numbers.
- Do not invent information.
- Do not use outside knowledge.
- Preserve the original meaning.
- Include important findings and details.
- Do not assume information missing from this section.


Document section {index}:

{chunk}

Section summary:
"""

    return _invoke_model(llm, prompt, cancel_check)


def _format_sections(section_summaries: list[str]) -> str:
    return "\n\n".join(
        f"Section {index + 1}:\n{summary}"
        for index, summary in enumerate(section_summaries)
    )


def _group_sections(
    section_summaries: list[str],
    max_chars: int,
) -> list[list[str]]:
    groups: list[list[str]] = []
    current: list[str] = []
    current_size = 0

    for summary in section_summaries:
        summary_size = len(summary) + 12

        if current and current_size + summary_size > max_chars:
            groups.append(current)
            current = []
            current_size = 0

        current.append(summary)
        current_size += summary_size

    if current:
        groups.append(current)

    return groups


def _condense_section_group(llm, group: list[str], cancel_check=None) -> str:
    prompt = f"""
You are IntelliDocs, an accurate document summarization assistant.

Merge the following document section summaries into one condensed,
factual summary.

Rules:
- Preserve important facts, names, dates, numbers and findings.
- Do not invent information.
- Do not use outside knowledge.
- Remove repetition while keeping important details.
- Output ONLY the condensed summary.
- Do not add an introduction or closing remarks.

Section summaries:

{_format_sections(group)}

Condensed summary:
"""

    return _invoke_model(llm, prompt, cancel_check)


def _build_bounded_context(
    llm,
    section_summaries: list[str],
    cancel_check=None,
) -> str:
    """Condense section summaries until they fit the prompt budget."""

    summaries = list(section_summaries)
    combined_context = _format_sections(summaries)
    max_rounds = 4
    rounds = 0
    condense_budget = max(
        SUMMARY_CONTEXT_CHAR_BUDGET * 3 // 2,
        SUMMARY_CONTEXT_CHAR_BUDGET + 1000,
    )

    while (
        len(combined_context) > SUMMARY_CONTEXT_CHAR_BUDGET
        and len(summaries) > 1
        and rounds < max_rounds
    ):
        groups = _group_sections(
            summaries,
            max_chars=condense_budget,
        )

        if len(groups) >= len(summaries):
            # Avoid an endless loop when a single section is oversized.
            break

        summaries = [
            _condense_section_group(llm, group, cancel_check)
            for group in groups
        ]
        combined_context = _format_sections(summaries)
        rounds += 1

    return combined_context


def _build_final_summary(
    llm,
    section_summaries: list[str],
    summary_format: str,
    cancel_check=None,
) -> str:
    combined_context = _build_bounded_context(
        llm,
        section_summaries,
        cancel_check,
    )

    instructions = SUMMARY_INSTRUCTIONS[summary_format]

    prompt = f"""
You are IntelliDocs, an accurate document summarization assistant.

Create a {summary_format} summary using the provided section summaries.

Requirements:
{instructions}

Accuracy rules:
- Use only the supplied document information.
- Never invent names, dates, numbers or findings.
- Preserve the original meaning.
- Avoid unnecessary repetition.
- Do not silently omit important findings.
- If information is unclear, state that it is unclear.
- Return clean, professional Markdown.
- Do not mention that you are summarizing intermediate summaries.
Output rules:
- Output ONLY the requested summary.
- Never address the user.
- Never include introductions or closing remarks.
- Never say "I hope this helps".
- Never mention the summarization process.
- Do not create sections unsupported by the source.
- Do not invent links, references, or citations.
- Start immediately with the first heading or summary paragraph.

Formatting rules:
- Start directly with the document summary.
- Never begin with "OK", "Sure", "It appears that", "You have provided", "Here is", or other conversational filler.
- Never describe the source material as "the provided summaries" or refer to summarization inputs.
- Use clear Markdown headings such as "## Section Title" for major sections.
- Do not use bold text as a substitute for section headings.
- Use "- " bullet points for key points, with each point on its own line.
- Use bold formatting sparingly for short labels only; never wrap headings, whole sentences, or long phrases in **.
- Leave blank lines between paragraphs and sections.
- Use short, readable paragraphs.
- Avoid dense walls of text.
- Maintain consistent spacing throughout.

Document section summaries:

{combined_context}

Format reminder:
- executive = concise high-level overview with Overview, Main Purpose, Key Findings and Key Conclusions.
- bullets = short overview followed by grouped "- " bullet takeaways.
- detailed = comprehensive section-by-section breakdown with a heading for each major section.
Your requested format is "{summary_format}" — follow that format's instructions and ignore the other two.

Final summary:
"""

    return _invoke_model(llm, prompt, cancel_check)


def generate_document_summary(
    chunks: list[str],
    summary_format: str = "executive",
    model_id: str = DEFAULT_MODEL_ID,
    cancel_check=None,
) -> dict:
    """
    Generate a full-document summary using every extracted document chunk.

    Each chunk is summarized individually before the final summary
    is generated, reducing the risk of losing information in long
    documents.
    """

    if summary_format not in SUPPORTED_FORMATS:
        raise ValueError("Unsupported summary format.")

    validated_model_id = validate_model_id(model_id)

    if not chunks:
        raise ValueError("No document content is available to summarize.")

    llm = get_llm(validated_model_id)

    try:
        non_empty_chunks = [
            chunk for chunk in chunks if chunk and chunk.strip()
        ]

        if not non_empty_chunks:
            raise ValueError("Document contains no readable content.")

        chunk_batches = _group_sections(
            non_empty_chunks,
            max_chars=SUMMARY_CONTEXT_CHAR_BUDGET,
        )

        section_summaries = [
            _summarize_chunk(
                llm,
                "\n\n".join(batch),
                index + 1,
                cancel_check,
            )
            for index, batch in enumerate(chunk_batches)
        ]

        final_summary = _build_final_summary(
            llm,
            section_summaries,
            summary_format,
            cancel_check,
        )

        return {
            "format": summary_format,
            "summary": final_summary,
            "model": validated_model_id,
            "total_chunks": len(chunks),
            "processed_chunks": len(non_empty_chunks),
        }

    except SummaryGenerationCancelled:
        raise

    except ModelError:
        raise

    except Exception as error:
        raise ModelGenerationError(
            "Unable to generate the document summary."
        ) from error