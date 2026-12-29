import json
import re
import time

import httpx
from langchain_ollama import ChatOllama

from rag.llm import OLLAMA_BASE_URL
from rag.models import (
    DEFAULT_MODEL_ID,
    ModelError,
    ModelGenerationError,
    validate_model_id,
)


# ============================================================
# CONFIGURATION
# ============================================================

MIN_CARDS = 1
MAX_CARDS = 30

FLASHCARD_NUM_CTX = 4096
FLASHCARD_NUM_PREDICT = 2048

MAX_CONTEXT_CHARS = 7000
MAX_SELECTED_CHUNKS = 10

MAX_RETRIES = 2


# ============================================================
# EXCEPTIONS
# ============================================================

class FlashcardGenerationCancelled(Exception):
    """Raised when flashcard generation is cancelled."""


# ============================================================
# LLM CONFIGURATION
# ============================================================

def _get_flashcard_llm(model_id: str) -> ChatOllama:
    """
    Create a dedicated LLM instance for flashcard generation.

    This configuration is separate from the shared LLM configuration
    used by Chat and Summaries.
    """

    return ChatOllama(
        model=model_id,
        temperature=0,
        reasoning=False,
        num_ctx=FLASHCARD_NUM_CTX,
        num_predict=FLASHCARD_NUM_PREDICT,
        format="json",
        base_url=OLLAMA_BASE_URL,
    )


# ============================================================
# MODEL INVOCATION
# ============================================================

def _invoke_model(llm, prompt, cancel_check=None):

    for attempt in range(2):

        if cancel_check and cancel_check():
            raise FlashcardGenerationCancelled(
                "Flashcard generation was cancelled."
            )

        try:
            response = llm.invoke(prompt)

            if cancel_check and cancel_check():
                raise FlashcardGenerationCancelled(
                    "Flashcard generation was cancelled."
                )

            return response.content

        except FlashcardGenerationCancelled:
            raise

        except (httpx.RemoteProtocolError, httpx.ReadError) as error:

            if attempt == 0:
                print(
                    "[FLASHCARD] Temporary connection error. "
                    "Retrying model request..."
                )
                time.sleep(1)
                continue

            raise ModelGenerationError(
                "The Ollama connection failed during flashcard generation."
            ) from error

        except ModelError:
            raise

        except Exception as error:
            raise ModelGenerationError(
                f"Flashcard model generation failed: {error}"
            ) from error

    raise ModelGenerationError(
        "Flashcard generation failed after retrying."
    )


# ============================================================
# CHUNK PREPARATION
# ============================================================

def _prepare_chunks(chunks):

    prepared = []

    for position, chunk in enumerate(chunks):

        if isinstance(chunk, dict):

            content = chunk.get("content", "")

            chunk_index = chunk.get(
                "chunk_index",
                position,
            )

        else:
            content = str(chunk)
            chunk_index = position

        if not isinstance(content, str):
            continue

        content = content.strip()

        if not content:
            continue

        try:
            chunk_index = int(chunk_index)
        except (TypeError, ValueError):
            continue

        prepared.append({
            "chunk_index": chunk_index,
            "content": content,
        })

    return prepared


# ============================================================
# CHUNK QUALITY SCORING
# ============================================================

def _chunk_quality_score(content: str) -> float:

    text = content.casefold()

    score = min(len(content) / 250, 5)

    important_patterns = [
        " is defined as ",
        " refers to ",
        " is a ",
        " consists of ",
        " includes ",
        " types of ",
        " advantages",
        " disadvantages",
        " difference between",
        " process of ",
        " steps involved",
        " purpose of ",
        " function of ",
        " responsible for ",
    ]

    for pattern in important_patterns:
        if pattern in text:
            score += 2

    if len(content) < 100:
        score -= 3

    return score


# ============================================================
# CHUNK SELECTION
# ============================================================

def _select_chunks(chunks, count):

    if len(chunks) <= MAX_SELECTED_CHUNKS:
        return chunks

    selected_count = min(
        MAX_SELECTED_CHUNKS,
        max(count, min(count * 2, MAX_SELECTED_CHUNKS)),
    )

    section_size = len(chunks) / selected_count

    selected = []

    for section in range(selected_count):

        start = int(section * section_size)
        end = int((section + 1) * section_size)

        section_chunks = chunks[start:end]

        if not section_chunks:
            continue

        best_chunk = max(
            section_chunks,
            key=lambda chunk: _chunk_quality_score(
                chunk["content"]
            ),
        )

        selected.append(best_chunk)

    return selected


# ============================================================
# CONTEXT BUILDING
# ============================================================

def _build_context(chunks):

    context_parts = []
    total_chars = 0

    for chunk in chunks:

        block = (
            f"\n[SOURCE CHUNK {chunk['chunk_index']}]\n"
            f"{chunk['content']}\n"
        )

        if total_chars + len(block) > MAX_CONTEXT_CHARS:

            remaining = MAX_CONTEXT_CHARS - total_chars

            if remaining > 100:
                context_parts.append(block[:remaining])

            break

        context_parts.append(block)
        total_chars += len(block)

    return "\n".join(context_parts)


# ============================================================
# JSON EXTRACTION
# ============================================================

def _extract_json(response):

    cleaned = response.strip()

    cleaned = re.sub(
        r"^```(?:json)?\s*",
        "",
        cleaned,
        flags=re.IGNORECASE,
    )

    cleaned = re.sub(
        r"\s*```$",
        "",
        cleaned,
    )

    start = cleaned.find("{")

    if start == -1:
        raise ValueError("No JSON object found.")

    decoder = json.JSONDecoder()

    payload, _ = decoder.raw_decode(cleaned[start:])

    if not isinstance(payload, dict):
        raise ValueError(
            "Response must contain a JSON object."
        )

    return payload


# ============================================================
# TEXT NORMALIZATION
# ============================================================

_TYPOGRAPHIC_REPLACEMENTS = str.maketrans({
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u2212": "-",
    "\u00a0": " ",
    "\u2022": " ",
    "\u25e6": " ",
    "\u25aa": " ",
    "\u25cf": " ",
    "\u2023": " ",
    "\uf0b7": " ",
})


def _normalize_text(text):
    cleaned = text.translate(_TYPOGRAPHIC_REPLACEMENTS)
    # Join words split by hyphenated line breaks in PDF extraction.
    cleaned = re.sub(r"-\s*\n\s*", "", cleaned)
    normalized = re.sub(r"\s+", " ", cleaned).strip().casefold()

    # PDF extraction often leaves spaces before punctuation
    # (for example "process id ."); models naturally remove them.
    return re.sub(
        r"\s+([.,;:!?])",
        r"\1",
        normalized,
    )


def _evidence_is_grounded(evidence, source_content):
    """Check that evidence is made only of text from the source chunk."""
    normalized_evidence = _normalize_text(evidence)
    normalized_source = _normalize_text(source_content)

    if not normalized_evidence:
        return False

    if normalized_evidence in normalized_source:
        return True

    # Some local models join two exact sentences from the same chunk
    # while omitting intervening bullet text. Accept that only when
    # every sentence fragment independently appears in the source.
    segments = [
        segment.strip()
        for segment in re.split(
            r"(?<=[.!?])\s+",
            normalized_evidence,
        )
        if segment.strip()
    ]

    if len(segments) < 2:
        return False

    return all(
        len(segment) >= 15 and segment in normalized_source
        for segment in segments
    )


# ============================================================
# FLASHCARD VALIDATION WITH DIAGNOSTICS
# ============================================================

def _resolve_grounded_chunk_index(evidence, source_index, valid_chunks):
    """Return the chunk index that grounds evidence, checking other selected chunks if needed."""
    source_content = valid_chunks.get(source_index)
    if source_content and _evidence_is_grounded(evidence, source_content):
        return source_index

    for candidate_index, candidate_content in valid_chunks.items():
        if candidate_index != source_index and _evidence_is_grounded(
            evidence,
            candidate_content,
        ):
            return candidate_index

    return None


def _collect_valid_cards(
    payload,
    chunks,
    requested_count,
    seen_questions=None,
    start_position=0,
):

    if not isinstance(payload, dict):
        raise ValueError(
            "Response must be a JSON object."
        )

    raw_cards = payload.get("cards")

    if not isinstance(raw_cards, list):
        raise ValueError(
            "Response must contain a cards array."
        )

    valid_chunks = {
        chunk["chunk_index"]: chunk["content"]
        for chunk in chunks
    }

    validated = []
    if seen_questions is None:
        seen_questions = set()

    print("\n========== FLASHCARD VALIDATION DEBUG ==========")
    print(f"Cards returned by model: {len(raw_cards)}")
    print(f"Cards requested: {requested_count}")

    for index, card in enumerate(raw_cards, 1):

        reason = None

        if not isinstance(card, dict):

            reason = "Response is not a JSON object."

        else:

            front = card.get("front")
            back = card.get("back")
            explanation = card.get("explanation")
            evidence = card.get("evidence")
            source_index = card.get("source_chunk_index")

            # Validate required text fields.
            if not all(
                isinstance(value, str) and value.strip()
                for value in (
                    front,
                    back,
                    explanation,
                    evidence,
                )
            ):

                reason = (
                    "Missing fields: required text fields are "
                    "missing or invalid."
                )

            # Validate source index.
            elif isinstance(source_index, bool):

                reason = (
                    "Invalid source index: source index cannot "
                    "be a boolean."
                )

            else:

                try:
                    source_index = int(source_index)

                except (TypeError, ValueError):

                    reason = (
                        f"Invalid source index: {source_index} "
                        "is not an integer."
                    )

                if reason is None:

                    resolved_index = _resolve_grounded_chunk_index(
                        evidence,
                        source_index,
                        valid_chunks,
                    )

                    if resolved_index is None:
                        if source_index not in valid_chunks:
                            reason = (
                                f"Source index not found: chunk "
                                f"{source_index} does not exist in "
                                "selected chunks."
                            )
                        else:
                            reason = (
                                f"Evidence mismatch: evidence is not "
                                f"an exact quotation from source "
                                f"chunk {source_index}."
                            )
                    else:

                        normalized_front = _normalize_text(
                            front
                        )

                        if normalized_front in seen_questions:

                            reason = (
                                "Duplicate question: this question "
                                "was already generated."
                            )

                        else:

                            seen_questions.add(
                                normalized_front
                            )

                            validated.append({
                                "front": front.strip(),
                                "back": back.strip(),
                                "explanation": explanation.strip(),
                                "evidence": evidence.strip(),
                                "source_chunk_index": resolved_index,
                                "position": start_position + len(validated),
                            })

        # Diagnostic output (no document content is logged).
        if reason:

            print(f"[REJECTED] Card {index}: {reason}")

            if isinstance(card, dict):
                print(
                    f"  Source index: "
                    f"{card.get('source_chunk_index', 'N/A')}"
                )

        else:

            print(
                f"[ACCEPTED] Card {index}: "
                f"{validated[-1]['front']}"
            )

    print("\n========== VALIDATION SUMMARY ==========")
    print(f"Accepted: {len(validated)}")
    print(f"Rejected: {len(raw_cards) - len(validated)}")
    print("========================================\n")

    return validated


def _validate_cards(payload, chunks, requested_count):

    validated = _collect_valid_cards(
        payload,
        chunks,
        requested_count,
    )

    if len(validated) < requested_count:

        raise ValueError(
            f"Only {len(validated)} valid flashcards were generated; "
            f"{requested_count} were requested."
        )

    return validated


def _build_flashcard_prompt(context, ask_count, excluded_questions=None):
    exclusion_block = ""
    if excluded_questions:
        listed = "\n".join(f"- {question}" for question in excluded_questions)
        exclusion_block = (
            "\n- Do NOT repeat or rephrase any of these already-generated "
            f"questions:\n{listed}"
        )

    return f"""
Create educational flashcards from ONLY the supplied source document.

Rules:
- Use only the supplied source content. Do not introduce outside knowledge or invent facts.
- Base each flashcard on one source chunk; do not combine unrelated chunks.
- front: one clear, educational question.
- back: a direct answer supported by the source.
- explanation: one or two short sentences explaining the answer using only the source.
- evidence: copy one short exact quotation from that source chunk verbatim. Prefer one contiguous sentence; do not join separate bullet points. Do not edit, summarize, or omit words. It must appear unchanged in that chunk.
- source_chunk_index: copy the integer N from the matching [SOURCE CHUNK N] label. Never use a list position or invent an index.
- Avoid duplicate or vague questions.{exclusion_block}
- Return exactly {ask_count} {"flashcard" if ask_count == 1 else "flashcards"}.

Return ONLY valid JSON (no markdown or commentary) in this exact shape:

{{
    "cards": [
        {{
            "front": "Question",
            "back": "Answer",
            "explanation": "Short explanation based only on the source.",
            "evidence": "Exact quotation from the source.",
            "source_chunk_index": 0
        }}
    ]
}}

DOCUMENT CONTENT:

{context}
"""


# ============================================================
# FLASHCARD GENERATION
# ============================================================

def generate_flashcards(
    chunks: list,
    count: int = 10,
    model_id: str = DEFAULT_MODEL_ID,
    cancel_check=None,
):

    # Validate requested count.
    if isinstance(count, bool) or not isinstance(count, int):
        raise ValueError(
            "Flashcard count must be an integer."
        )

    if not MIN_CARDS <= count <= MAX_CARDS:
        raise ValueError(
            f"Flashcard count must be between "
            f"{MIN_CARDS} and {MAX_CARDS}."
        )

    # Validate model allowlist.
    validated_model_id = validate_model_id(model_id)

    # Prepare source chunks.
    prepared_chunks = _prepare_chunks(chunks)

    if not prepared_chunks:
        raise ValueError(
            "No valid document chunks were provided."
        )

    # Select document-wide source chunks.
    selected_chunks = _select_chunks(
        prepared_chunks,
        count,
    )

    if not selected_chunks:
        raise ValueError(
            "Unable to select source chunks."
        )

    context = _build_context(selected_chunks)

    if not context.strip():
        raise ValueError(
            "Document context is empty."
        )

    print("\n========== FLASHCARD GENERATION ==========")
    print(f"Model: {validated_model_id}")
    print(f"Requested cards: {count}")
    print(f"Total document chunks: {len(prepared_chunks)}")
    print(f"Selected chunks: {len(selected_chunks)}")
    print(f"Context characters: {len(context)}")
    print("===========================================\n")

    llm = _get_flashcard_llm(validated_model_id)

    last_error = None
    collected_cards = []
    seen_questions = set()

    for attempt in range(MAX_RETRIES):

        if cancel_check and cancel_check():
            raise FlashcardGenerationCancelled(
                "Flashcard generation was cancelled."
            )

        remaining = count - len(collected_cards)
        # Request a small buffer when generating multiple cards (or on retry)
        # so one rejected card does not invalidate the whole batch.
        extra = 2 if (count > 1 or attempt > 0) else 0
        ask_count = min(MAX_CARDS, remaining + extra)

        prompt = _build_flashcard_prompt(
            context=context,
            ask_count=ask_count,
            excluded_questions=[
                card["front"] for card in collected_cards
            ],
        )

        try:

            print(
                f"[FLASHCARD] Generation attempt "
                f"{attempt + 1}/{MAX_RETRIES}"
            )

            raw_response = _invoke_model(
                llm,
                prompt,
                cancel_check=cancel_check,
            )

            payload = _extract_json(
                str(raw_response)
            )

            new_cards = _collect_valid_cards(
                payload,
                selected_chunks,
                remaining,
                seen_questions=seen_questions,
                start_position=len(collected_cards),
            )

            collected_cards.extend(new_cards)

            if len(collected_cards) >= count:
                final_cards = collected_cards[:count]
                print(
                    "[FLASHCARD] Generation completed successfully."
                )
                return {
                    "cards": final_cards,
                    "model": validated_model_id,
                    "total_chunks": len(prepared_chunks),
                    "selected_chunks": len(selected_chunks),
                    "total_cards": len(final_cards),
                }

            last_error = ValueError(
                f"Only {len(collected_cards)} valid flashcards were "
                f"generated; {count} were requested."
            )
            print(
                f"[FLASHCARD] Attempt {attempt + 1} incomplete: "
                f"{last_error}"
            )

            if attempt < MAX_RETRIES - 1:
                print(
                    "[FLASHCARD] Retrying generation for remaining cards..."
                )

        except FlashcardGenerationCancelled:
            raise

        except ModelError:
            raise

        except Exception as error:

            last_error = error

            print(
                f"[FLASHCARD] Attempt {attempt + 1} failed: "
                f"{error}"
            )

            if attempt < MAX_RETRIES - 1:

                print(
                    "[FLASHCARD] Retrying generation..."
                )

                continue

    if collected_cards:
        print(
            f"[FLASHCARD] Returning {len(collected_cards)} valid "
            f"flashcards (requested {count})."
        )
        return {
            "cards": collected_cards,
            "model": validated_model_id,
            "total_chunks": len(prepared_chunks),
            "selected_chunks": len(selected_chunks),
            "total_cards": len(collected_cards),
        }

    raise ModelGenerationError(
        "Unable to generate valid source-grounded flashcards. "
        "Please try again."
    ) from last_error