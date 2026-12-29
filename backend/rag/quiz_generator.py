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

MIN_QUESTIONS = 1
MAX_QUESTIONS = 20

QUIZ_NUM_CTX = 4096
QUIZ_NUM_PREDICT = 2048

MAX_CONTEXT_CHARS = 7000
MAX_SELECTED_CHUNKS = 10

MAX_RETRIES = 2

SUPPORTED_DIFFICULTIES = {"all", "easy", "medium", "hard"}


# ============================================================
# EXCEPTIONS
# ============================================================

class QuizGenerationCancelled(Exception):
    """Raised when quiz generation is cancelled."""


# ============================================================
# LLM CONFIGURATION
# ============================================================

def _get_quiz_llm(model_id: str) -> ChatOllama:
    """
    Create a dedicated LLM instance for quiz generation.

    This configuration is separate from the shared LLM configuration
    used by Chat and Summaries.
    """

    return ChatOllama(
        model=model_id,
        temperature=0,
        reasoning=False,
        num_ctx=QUIZ_NUM_CTX,
        num_predict=QUIZ_NUM_PREDICT,
        format="json",
        base_url=OLLAMA_BASE_URL,
    )


# ============================================================
# MODEL INVOCATION
# ============================================================

def _invoke_model(llm, prompt, cancel_check=None):

    for attempt in range(2):

        if cancel_check and cancel_check():
            raise QuizGenerationCancelled(
                "Quiz generation was cancelled."
            )

        try:
            response = llm.invoke(prompt)

            if cancel_check and cancel_check():
                raise QuizGenerationCancelled(
                    "Quiz generation was cancelled."
                )

            return response.content

        except QuizGenerationCancelled:
            raise

        except (httpx.RemoteProtocolError, httpx.ReadError) as error:

            if attempt == 0:
                print(
                    "[QUIZ] Temporary connection error. "
                    "Retrying model request..."
                )
                time.sleep(1)
                continue

            raise ModelGenerationError(
                "The Ollama connection failed during quiz generation."
            ) from error

        except ModelError:
            raise

        except Exception as error:
            raise ModelGenerationError(
                f"Quiz model generation failed: {error}"
            ) from error

    raise ModelGenerationError(
        "Quiz generation failed after retrying."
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

def _normalize_text(text):

    normalized = re.sub(
        r"\s+",
        " ",
        text,
    ).strip().casefold()

    # PDF extraction often leaves spaces before punctuation
    # (for example "process id ."); models naturally remove them.
    return re.sub(
        r"\s+([.,;:!?])",
        r"\1",
        normalized,
    )


_STOP_WORDS = frozenset({
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "by",
    "can", "could", "did", "do", "does", "for", "from", "had", "has",
    "have", "he", "her", "hers", "him", "his", "how", "i", "if", "in",
    "into", "is", "it", "its", "may", "might", "more", "most", "must",
    "no", "not", "of", "on", "or", "our", "out", "over", "she", "should",
    "so", "some", "such", "than", "that", "the", "their", "them", "then",
    "there", "these", "they", "this", "those", "through", "to", "too",
    "under", "up", "use", "used", "using", "very", "was", "we", "were",
    "what", "when", "where", "which", "while", "who", "will", "with",
    "would", "you", "your",
})


def _extract_content_tokens(text: str) -> set[str]:
    """Return meaningful lowercase alphanumeric tokens for grounding checks."""
    return {
        token
        for token in re.findall(r"[a-z0-9]{3,}", text.casefold())
        if token not in _STOP_WORDS
    }


def _evidence_is_grounded(evidence, source_content):
    """Check that an explanation is grounded in the cited source chunk."""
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

    if len(segments) >= 2 and all(
        len(segment) >= 15 and segment in normalized_source
        for segment in segments
    ):
        return True

    # Explanations are often paraphrased rather than verbatim quotes;
    # verify that a majority of meaningful content terms appear in the chunk.
    evidence_tokens = _extract_content_tokens(normalized_evidence)
    source_tokens = _extract_content_tokens(normalized_source)

    if not evidence_tokens or not source_tokens:
        return False

    overlap_ratio = len(evidence_tokens & source_tokens) / len(evidence_tokens)
    return overlap_ratio >= 0.5


# ============================================================
# QUIZ QUESTION VALIDATION WITH DIAGNOSTICS
# ============================================================

def _validate_questions(payload, chunks, requested_count, difficulty):

    if not isinstance(payload, dict):
        raise ValueError(
            "Response must be a JSON object."
        )

    raw_questions = payload.get("questions")

    if not isinstance(raw_questions, list):
        raise ValueError(
            "Response must contain a questions array."
        )

    valid_chunks = {
        chunk["chunk_index"]: chunk["content"]
        for chunk in chunks
    }

    validated = []
    seen_questions = set()

    print("\n========== QUIZ VALIDATION DEBUG ==========")
    print(f"Questions returned by model: {len(raw_questions)}")
    print(f"Questions requested: {requested_count}")
    print(f"Difficulty filter: {difficulty}")

    for index, question in enumerate(raw_questions, 1):

        reason = None

        if not isinstance(question, dict):

            reason = "Response is not a JSON object."

        else:

            q_text = question.get("question")
            options = question.get("options")
            correct_index = question.get("correctIndex")
            explanation = question.get("explanation")
            source_index = question.get("source_chunk_index")

            # Validate required text fields.
            if not isinstance(q_text, str) or not q_text.strip():

                reason = (
                    "Missing field: question text is missing or invalid."
                )

            # Validate options.
            elif not (
                isinstance(options, list)
                and len(options) == 4
                and all(
                    isinstance(opt, str) and opt.strip()
                    for opt in options
                )
                and len({_normalize_text(opt) for opt in options}) == 4
            ):

                reason = (
                    "Invalid options: exactly four distinct non-empty "
                    "option strings are required."
                )

            # Validate correct index.
            elif isinstance(correct_index, bool):

                reason = (
                    "Invalid correct index: cannot be a boolean."
                )

            else:

                try:
                    correct_index = int(correct_index)
                except (TypeError, ValueError):

                    reason = (
                        f"Invalid correct index: {correct_index} "
                        "is not an integer."
                    )

                if reason is None:

                    if not (0 <= correct_index <= 3):

                        reason = (
                            "Invalid correct index: must be between "
                            "0 and 3 inclusive."
                        )

                if reason is None:

                    # Validate source index.
                    try:
                        source_index = int(source_index)
                    except (TypeError, ValueError):

                        reason = (
                            f"Invalid source index: {source_index} "
                            "is not an integer."
                        )

                if reason is None:

                    source_content = valid_chunks.get(source_index)

                    if not source_content:

                        reason = (
                            f"Source index not found: chunk "
                            f"{source_index} does not exist in "
                            "selected chunks."
                        )

                    # Explanation must exist in the source.
                    elif not isinstance(explanation, str) or not explanation.strip():

                        reason = (
                            "Missing field: explanation is missing "
                            "or invalid."
                        )

                    elif not _evidence_is_grounded(
                        explanation,
                        source_content,
                    ):

                        reason = (
                            f"Explanation mismatch: explanation is not "
                            f"grounded in source chunk {source_index}."
                        )

                    else:

                        normalized_question = _normalize_text(q_text)

                        if normalized_question in seen_questions:

                            reason = (
                                "Duplicate question: this question "
                                "was already generated."
                            )

                        else:

                            seen_questions.add(
                                normalized_question
                            )

                            validated.append({
                                "question": q_text.strip(),
                                "options": [
                                    opt.strip() for opt in options
                                ],
                                "correctIndex": correct_index,
                                "explanation": explanation.strip(),
                                "source_chunk_index": source_index,
                                "difficulty": (
                                    question.get("difficulty")
                                    or difficulty
                                    or "mixed"
                                ),
                                "position": len(validated),
                            })

        # Diagnostic output (no document content is logged).
        if reason:

            print(f"[REJECTED] Question {index}: {reason}")

            if isinstance(question, dict):
                print(
                    f"  Source index: "
                    f"{question.get('source_chunk_index', 'N/A')}"
                )

        else:

            print(
                f"[ACCEPTED] Question {index}: "
                f"{validated[-1]['question']}"
            )

    print("\n========== VALIDATION SUMMARY ==========")
    print(f"Accepted: {len(validated)}")
    print(f"Rejected: {len(raw_questions) - len(validated)}")
    print("========================================\n")

    if len(validated) < requested_count:

        raise ValueError(
            f"Only {len(validated)} valid quiz questions were generated; "
            f"{requested_count} were requested."
        )

    return validated


# ============================================================
# QUIZ GENERATION
# ============================================================

def generate_quiz(
    chunks: list,
    count: int = 5,
    difficulty: str = "all",
    model_id: str = DEFAULT_MODEL_ID,
    cancel_check=None,
):

    # Validate requested count.
    if isinstance(count, bool) or not isinstance(count, int):
        raise ValueError(
            "Quiz count must be an integer."
        )

    if not MIN_QUESTIONS <= count <= MAX_QUESTIONS:
        raise ValueError(
            f"Quiz count must be between "
            f"{MIN_QUESTIONS} and {MAX_QUESTIONS}."
        )

    if difficulty not in SUPPORTED_DIFFICULTIES:
        raise ValueError(
            f"Unsupported difficulty: {difficulty}."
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

    print("\n========== QUIZ GENERATION ==========")
    print(f"Model: {validated_model_id}")
    print(f"Requested questions: {count}")
    print(f"Difficulty: {difficulty}")
    print(f"Total document chunks: {len(prepared_chunks)}")
    print(f"Selected chunks: {len(selected_chunks)}")
    print(f"Context characters: {len(context)}")
    print("===========================================\n")

    llm = _get_quiz_llm(validated_model_id)

    difficulty_instruction = ""
    if difficulty != "all":
        difficulty_instruction = (
            f"- Target difficulty: {difficulty}. "
            f"Tag each question's difficulty field accordingly.\n"
        )
    else:
        difficulty_instruction = (
            "- Tag each question's difficulty field as easy, medium, "
            "or hard based on its complexity.\n"
        )

    prompt = f"""
Create multiple-choice quiz questions from ONLY the supplied source document.

Rules:
- Use only the supplied source content. Do not introduce outside knowledge or invent facts.
- Base each question on one source chunk; do not combine unrelated chunks.
- question: one clear, educational multiple-choice question.
- options: exactly four distinct answer choices.
- CRITICAL MCQ QUALITY RULE: Exactly ONE option (at correctIndex) may be true according to the source chunk. The other three options MUST be clearly false, contradicted by the source, or not mentioned in the source.
- NEVER put multiple true features, benefits, or list items from the document as separate options in a "Which of the following is a feature/benefit/step..." question. If a chunk lists multiple features, either ask "Which of the following is NOT a feature..." (3 true items + 1 clearly false distractor) OR ask about a single specific fact with 3 clearly incorrect distractors.
- correctIndex: the zero-based index (0-3) of the single unambiguously correct option.
- explanation: one or two short sentences explaining why options[correctIndex] is correct using only the source.
- source_chunk_index: copy the integer N from the matching [SOURCE CHUNK N] label. Never use a list position or invent an index.
- difficulty: tag each question as easy, medium, or hard.
- Avoid duplicate or vague questions.
- Return exactly {count} {"question" if count == 1 else "questions"}.
{difficulty_instruction}
Return ONLY valid JSON (no markdown or commentary) in this exact shape:

{{
    "questions": [
        {{
            "question": "Question text?",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "correctIndex": 0,
            "explanation": "Short explanation based only on the source.",
            "source_chunk_index": 0,
            "difficulty": "medium"
        }}
    ]
}}

DOCUMENT CONTENT:

{context}
"""

    last_error = None

    for attempt in range(MAX_RETRIES):

        if cancel_check and cancel_check():
            raise QuizGenerationCancelled(
                "Quiz generation was cancelled."
            )

        try:

            print(
                f"[QUIZ] Generation attempt "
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

            questions = _validate_questions(
                payload,
                selected_chunks,
                count,
                difficulty,
            )

            print(
                "[QUIZ] Generation completed successfully."
            )

            return {
                "questions": questions,
                "model": validated_model_id,
                "total_chunks": len(prepared_chunks),
                "selected_chunks": len(selected_chunks),
                "total_questions": len(questions),
            }

        except QuizGenerationCancelled:
            raise

        except ModelError:
            raise

        except Exception as error:

            last_error = error

            print(
                f"[QUIZ] Attempt {attempt + 1} failed: "
                f"{error}"
            )

            if attempt < MAX_RETRIES - 1:

                print(
                    "[QUIZ] Retrying generation..."
                )

                continue

    raise ModelGenerationError(
        "Unable to generate valid source-grounded quiz questions. "
        "Please try again."
    ) from last_error
