import re

from rag.llm import get_llm


HEADING_PREFIX_RE = re.compile(r"^\s*#{1,6}\s*")
STAR_BULLET_RE = re.compile(r"^(\s*)[*•]\s+")
BULLET_LINE_RE = re.compile(r"^\s*(?:[-*•]\s+|\d+[.)]\s+)")
SEPARATOR_LINE_RE = re.compile(r"^\s*(?:---+|\*\*\*+|___+)\s*$")


def build_answer_prompt(question: str, context: str) -> str:
    """Build a grounded prompt that also enforces clear, natural writing."""
    return f"""You are IntelliDocs, a careful document assistant.

Answer the user's question using ONLY the provided document excerpts.

Accuracy rules:
- Never invent facts, numbers, names, dates, or citations.
- If the excerpts do not contain enough information, say so plainly and identify what is missing.
- Preserve exact names, numbers, units, dates, fiscal years, and labels from the excerpts. Do not guess truncated values.
- Do not use outside knowledge to fill gaps.

Writing quality rules:
- Start directly with a normal word and the answer. Never start with *, -, #, a bullet symbol, or any decorative symbol.
- Do not use asterisks anywhere: no **bold**, no *italic*, no * bullet lists, and no *emphasis*.
- Write in clear, natural, concise English. Prefer plain sentences and short paragraphs.
- Lead with the most useful finding, then add supporting details. Group closely related facts instead of repeating them in separate sections.
- Avoid robotic headings such as "Distribution", "Breakdown", or "Analysis" when describing a single record or a trivial 100% share. For example, write "There was 1 visit lasting 7 days" instead of a separate duration-distribution heading.
- When a category has only one value, state the value directly instead of emphasizing a percentage unless the percentage itself is meaningful.
- Do not create a separate labeled section for every field in a single record. Combine closely related facts into a short overview paragraph or a few bullets.
- Do not repeat the same fact in multiple sections. Omit low-value lines such as zero counts unless the user asked for a complete breakdown.
- Use short headings only when they genuinely improve scanability; end a heading with a colon. For lists, use plain hyphens (-) or numbers (1.) only.
- Use readable spacing: leave one blank line between paragraphs, after headings, and before or after lists. Never produce a dense wall of text.
- Use plain text formatting only: no Markdown symbols such as **, ##, backticks, or Markdown tables.
- Keep totals, averages, and comparisons consistent with the excerpts. If a label or value is ambiguous or truncated in the excerpts, say so briefly rather than completing it from assumption.

Document excerpts:
{context}

Question:
{question}

Answer:
"""


def clean_answer_text(raw_answer) -> str:
    """Normalize generated text into readable plain text.

    This guarantees the visible answer never starts with an asterisk or
    Markdown marker and has consistent spacing between paragraphs and lists.
    """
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

    items = []

    for raw_line in text.split("\n"):
        stripped = raw_line.strip()

        if not stripped:
            if items and items[-1]["kind"] != "blank":
                items.append({"kind": "blank", "text": ""})
            continue

        if SEPARATOR_LINE_RE.match(stripped):
            continue

        is_heading = bool(HEADING_PREFIX_RE.match(stripped))
        line = HEADING_PREFIX_RE.sub("", raw_line)
        line = STAR_BULLET_RE.sub(r"\1- ", line)
        line = line.replace("*", "").replace("`", "").rstrip()

        if not line:
            continue

        stripped_line = line.strip()
        kind = "heading" if is_heading else "text"
        if BULLET_LINE_RE.match(stripped_line):
            kind = "list"

        items.append({"kind": kind, "text": stripped_line})

    while items and items[0]["kind"] == "blank":
        items.pop(0)
    while items and items[-1]["kind"] == "blank":
        items.pop()

    output = []

    def append_blank():
        if output and output[-1] != "":
            output.append("")

    for index, item in enumerate(items):
        if item["kind"] == "blank":
            append_blank()
            continue

        text_line = item["text"]

        if item["kind"] == "heading":
            append_blank()
            output.append(text_line)
            append_blank()
            continue

        if item["kind"] == "list":
            # Add breathing room only before the first item of a list.
            if (
                output
                and output[-1] != ""
                and not BULLET_LINE_RE.match(output[-1])
            ):
                append_blank()
            output.append(text_line)
            continue

        # Separate prose from a preceding list.
        if output and output[-1] != "" and BULLET_LINE_RE.match(output[-1]):
            append_blank()

        # Add a blank line after a short heading-style line ending in ":".
        if (
            output
            and output[-1] != ""
            and output[-1].endswith(":")
            and len(output[-1].split()) <= 10
        ):
            append_blank()

        output.append(text_line)

        next_item = items[index + 1] if index + 1 < len(items) else None
        if (
            next_item
            and next_item["kind"] == "text"
            and text_line.endswith(":")
            and len(text_line.split()) <= 10
        ):
            append_blank()

    result = "\n".join(output)
    result = re.sub(r"\n{3,}", "\n\n", result).strip()
    # Guard against any remaining leading Markdown marker.
    result = re.sub(r"^[#*\s]+", "", result)
    return result.strip()


def generate_answer(question: str, context: str) -> str:
    """
    Generate an answer using the user's question
    and retrieved document context.
    """

    llm = get_llm()

    prompt = build_answer_prompt(question=question, context=context)

    response = llm.invoke(prompt)

    raw_answer = str(response.content or "")
    return clean_answer_text(raw_answer) or raw_answer.strip()
