import re

from rag.llm import get_llm
from rag.models import (
    DEFAULT_MODEL_ID,
    ModelError,
    ModelGenerationError,
    validate_model_id,
)


CODE_BLOCK_RE = re.compile(r"```[^\n`]*\n.*?```", re.DOTALL)


def build_answer_prompt(question: str, context: str) -> str:
    """Build a grounded prompt that supports Markdown and code generation."""
    return f"""You are IntelliDocs, a careful document assistant.

Answer the user's question using the provided document excerpts when they are relevant.

Accuracy rules:
- Never invent facts, numbers, names, dates, or citations about the user's documents.
- If the excerpts do not contain enough information for a document question, say so plainly and identify what is missing.
- Preserve exact names, numbers, units, dates, fiscal years, and labels from the excerpts. Do not guess truncated values.
- For document questions, do not use outside knowledge to fill gaps.

Code and file generation:
- When the user asks you to write or generate code (for example C, C++, Python, JavaScript, HTML, CSS, or SQL), produce complete, correct, ready-to-use code even if it is not in the excerpts.
- Always wrap code in a Markdown fenced code block and label the language, such as ```c, ```cpp, ```python, or ```javascript. Never put code in plain text.
- Keep the code's indentation and formatting exact. Briefly explain how to compile or run it when helpful.
- When the user asks to create a Markdown file or .md file, return the complete file content inside a ```markdown fenced code block.
- Use normal Markdown formatting (headings, bold text, lists, tables, inline code, and code blocks) to make answers easy to read.

Writing quality rules:
- Start directly with the answer. Do not open with filler like "Sure" or "Here is".
- Write in clear, concise English. Lead with the most useful result, then add supporting details.
- Use short headings only when they genuinely improve scanability. Leave one blank line between paragraphs, headings, and lists.
- Keep totals, averages, and comparisons consistent with the excerpts. If a label or value is ambiguous or truncated in the excerpts, say so briefly.

Document excerpts:
{context}

Question:
{question}

Answer:
"""


def clean_answer_text(raw_answer) -> str:
    """Normalize generated text while preserving Markdown and fenced code."""
    text = str(raw_answer or "")
    text = (
        text.replace("\r\n", "\n")
        .replace("\r", "\n")
        .replace("\u200b", "")
        .replace("\ufeff", "")
        .strip()
    )

    if not text:
        return ""

    parts = []
    last_index = 0

    for match in CODE_BLOCK_RE.finditer(text):
        before = text[last_index:match.start()]
        code_block = match.group(0)

        before = re.sub(r"[ \t]+\n", "\n", before)
        before = re.sub(r"\n{3,}", "\n\n", before).strip("\n")
        if before.strip():
            parts.append(before)

        parts.append(code_block.rstrip())
        last_index = match.end()

    tail = text[last_index:]
    tail = re.sub(r"[ \t]+\n", "\n", tail)
    tail = re.sub(r"\n{3,}", "\n\n", tail).strip("\n")
    if tail.strip():
        parts.append(tail)

    return "\n\n".join(parts).strip()


def generate_answer(
    question: str,
    context: str,
    model_id: str = DEFAULT_MODEL_ID,
) -> str:
    """
    Generate an answer using the user's question, retrieved document
    context, and the selected approved Ollama model.
    """
    validated_model_id = validate_model_id(model_id)
    llm = get_llm(validated_model_id)

    prompt = build_answer_prompt(question=question, context=context)

    try:
        response = llm.invoke(prompt)
    except ModelError:
        raise
    except Exception as error:
        raise ModelGenerationError(
            "The selected AI model failed to generate a response. "
            "Please try again."
        ) from error

    raw_answer = str(response.content or "")
    return clean_answer_text(raw_answer) or raw_answer.strip()
