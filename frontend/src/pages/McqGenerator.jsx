import { useCallback, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { DEFAULT_AI_MODEL_ID } from "../services/models";
import { generateQuiz } from "../services/quizzes";

export default function McqGenerator() {
  const showToast = useToast();
  const [searchParams] = useSearchParams();
  const {
    documents,
    documentsLoading,
    preferences,
    aiModels,
    getAuthToken,
  } = useWorkspace();

  const indexedDocuments = useMemo(
    () => documents.filter((doc) => doc.status === "Completed"),
    [documents],
  );

  const requestedId = searchParams.get("doc");
  const defaultDocId =
    indexedDocuments.find((doc) => doc.id === requestedId)?.id ??
    indexedDocuments[0]?.id ??
    "";

  const [selectedDocId, setSelectedDocId] = useState(defaultDocId);
  const [questionCount, setQuestionCount] = useState(
    String(preferences.ai.defaultMcqCount ?? 5),
  );
  const [difficulty, setDifficulty] = useState("all");
  const [selectedModel, setSelectedModel] = useState(DEFAULT_AI_MODEL_ID);
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedQuestions, setGeneratedQuestions] = useState([]);
  const [quizMeta, setQuizMeta] = useState(null);

  const activeDoc =
    indexedDocuments.find((doc) => doc.id === selectedDocId) ??
    indexedDocuments[0] ??
    null;

  const questions = useMemo(
    () => (generatedQuestions.length > 0 ? generatedQuestions : []),
    [generatedQuestions],
  );

  const answeredCount = questions.filter(
    (q) => answers[q.id] !== undefined,
  ).length;
  const correctCount = questions.filter(
    (q) => answers[q.id] === q.correctIndex,
  ).length;

  function handleSelectOption(questionId, optionIndex) {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionIndex }));
  }

  function handleDocChange(nextId) {
    setSelectedDocId(nextId);
    setAnswers({});
    setSubmitted(false);
    setGeneratedQuestions([]);
    setQuizMeta(null);
  }

  function handleResetQuiz() {
    setAnswers({});
    setSubmitted(false);
    setGeneratedQuestions([]);
    setQuizMeta(null);
    showToast("Quiz reset. Ready to generate a new one.");
  }

  const handleGenerateQuiz = useCallback(async () => {
    if (!activeDoc) {
      showToast("Please select a document first.");
      return;
    }

    const parsedCount = Number(questionCount);
    if (!Number.isInteger(parsedCount) || parsedCount < 1 || parsedCount > 20) {
      showToast("Please enter a question count between 1 and 20.");
      return;
    }

    setIsGenerating(true);

    try {
      const result = await generateQuiz(getAuthToken, {
        documentId: activeDoc.id,
        count: parsedCount,
        difficulty,
        modelId: selectedModel,
      });

      const rawQuestions = result?.questions || [];
      const generated = rawQuestions.map((q, index) => ({
        ...q,
        id: q.id ?? `q-${q.position ?? index}`,
        citation:
          q.citation ||
          (q.source_chunk_index !== undefined
            ? `Chunk ${q.source_chunk_index + 1}`
            : "Document"),
      }));
      const quiz = result?.quiz || {};

      if (!generated.length) {
        showToast("No quiz questions were generated. Try again.");
        return;
      }

      setGeneratedQuestions(generated);
      setQuizMeta(quiz);
      setAnswers({});
      setSubmitted(false);

      showToast(
        `Quiz generated: ${generated.length} question${
          generated.length === 1 ? "" : "s"
        } from "${quiz.document_name || activeDoc.name}".`,
      );
    } catch (error) {
      console.error("Quiz generation error:", error);
      showToast(
        error.message || "Unable to generate quiz. Please try again.",
      );
    } finally {
      setIsGenerating(false);
    }
  }, [
    activeDoc,
    questionCount,
    difficulty,
    selectedModel,
    getAuthToken,
    showToast,
  ]);

  function handleSubmitQuiz() {
    if (answeredCount === 0) {
      showToast("Select at least one answer before grading.");
      return;
    }
    setSubmitted(true);
    showToast(`Quiz graded: ${correctCount}/${questions.length} correct.`);
  }

  return (
    <AppLayout title="MCQ Generator">
      <main className="scrollbar-subtle mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col gap-gutter-lg overflow-y-auto p-gutter-md sm:p-gutter-lg lg:p-page-margin">
        <header className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              MCQ Quiz Generator
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Generate citation-grounded practice quizzes directly from your
              indexed documents.
            </p>
          </div>
          {activeDoc && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleGenerateQuiz}
                disabled={isGenerating}
                className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  quiz
                </span>
                {isGenerating ? "Generating Quiz…" : "Generate Quiz"}
              </button>
              <button
                type="button"
                onClick={handleResetQuiz}
                disabled={!questions.length}
                className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed hover:!bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  refresh
                </span>
                Reset Quiz
              </button>
            </div>
          )}
        </header>

        {documentsLoading && indexedDocuments.length === 0 ? (
          <div
            role="status"
            aria-live="polite"
            className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl text-center"
          >
            <span
              className="h-8 w-8 animate-spin rounded-full border-4 border-light-surface-container border-t-light-primary"
              aria-hidden="true"
            />
            <p className="font-body text-body-md text-light-on-surface-variant">
              Loading your documents...
            </p>
          </div>
        ) : !activeDoc ? (
          <div className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
            <span className="material-symbols-outlined text-headline-lg text-light-primary" aria-hidden="true">
              quiz
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              No indexed documents available
            </h2>
            <p className="max-w-md font-body text-body-md text-light-on-surface-variant">
              Upload and index a document in My Documents to generate practice
              questions.
            </p>
            <Link
              to="/documents"
              className="rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary"
            >
              Go to My Documents
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
            <aside className="flex flex-col gap-gutter-sm rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-md shadow-sm lg:sticky lg:top-0 lg:col-span-4 lg:p-gutter-lg">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="mcq-doc-select"
                  className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  Source Document
                </label>
                <Select
                  id="mcq-doc-select"
                  value={activeDoc.id}
                  onChange={(e) => handleDocChange(e.target.value)}
                  wrapperClassName="w-full"
                  className="w-full"
                >
                  {indexedDocuments.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-md">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="mcq-count-input"
                    className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                  >
                    Question Count
                  </label>
                  <span className="font-body text-body-xs text-light-on-surface-variant">
                    1–20
                  </span>
                </div>
                <input
                  id="mcq-count-input"
                  type="number"
                  min={1}
                  max={20}
                  step={1}
                  value={questionCount}
                  onChange={(e) => {
                    setQuestionCount(e.target.value);
                    setAnswers({});
                    setSubmitted(false);
                  }}
                  onBlur={() => {
                    const parsed = Number.parseInt(questionCount, 10);
                    if (Number.isNaN(parsed)) {
                      setQuestionCount("5");
                    } else {
                      setQuestionCount(String(Math.min(20, Math.max(1, parsed))));
                    }
                  }}
                  disabled={isGenerating}
                  className="w-full rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-body text-body-md text-light-on-surface focus:border-light-primary focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                />
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-md">
                <label
                  htmlFor="mcq-difficulty-select"
                  className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  Difficulty Filter
                </label>
                <Select
                  id="mcq-difficulty-select"
                  value={difficulty}
                  onChange={(e) => {
                    setDifficulty(e.target.value);
                    setAnswers({});
                    setSubmitted(false);
                  }}
                  wrapperClassName="w-full"
                  className="w-full"
                >
                  <option value="all">Mixed Difficulty</option>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </Select>
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-md">
                <label
                  htmlFor="mcq-model-select"
                  className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  AI Model
                </label>
                <Select
                  id="mcq-model-select"
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  wrapperClassName="w-full"
                  className="w-full"
                  disabled={isGenerating}
                >
                  {(aiModels.length > 0
                    ? aiModels
                    : [
                        {
                          id: DEFAULT_AI_MODEL_ID,
                          display_name: "Llama 3.1 8B",
                          installed: true,
                        },
                      ]
                  ).map((model) => (
                    <option
                      key={model.id}
                      value={model.id}
                      disabled={model.installed === false}
                    >
                      {model.display_name}
                      {model.installed === false ? " · Not installed" : ""}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-md">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-light-on-surface-variant">
                    Progress
                  </span>
                  <span className="font-mono text-mono-sm text-light-on-surface">
                    {answeredCount}/{questions.length} answered
                  </span>
                </div>
                {submitted && (
                  <div className="rounded bg-light-surface-container-low p-gutter-md">
                    <p className="font-headline text-headline-sm text-light-primary">
                      Score: {correctCount} / {questions.length}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {Math.round(
                        (correctCount / questions.length) * 100,
                      )}% accuracy
                    </p>
                  </div>
                )}
              </div>
            </aside>

            <section className="flex flex-col gap-gutter-md lg:col-span-8">
              {questions.length === 0 && (
                <div
                  className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center"
                >
                  <span
                    className="material-symbols-outlined text-headline-lg text-light-primary"
                    aria-hidden="true"
                  >
                    quiz
                  </span>
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    No quiz generated yet
                  </h2>
                  <p className="max-w-md font-body text-body-md text-light-on-surface-variant">
                    Select a document above and click{" "}
                    <strong>Generate Quiz</strong> to create practice
                    multiple-choice questions from its content.
                  </p>
                </div>
              )}
              {questions.length > 0 &&
                questions.map((item, qIndex) => {
                  const selected = answers[item.id];
                  return (
                    <article
                      key={item.id}
                      className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-gutter-md">
                        <h2 className="font-title text-title-md text-light-on-surface">
                          {qIndex + 1}. {item.question}
                        </h2>
                        <span className="shrink-0 rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-sm uppercase text-light-primary">
                          {item.difficulty}
                        </span>
                      </div>

                      <div className="flex flex-col gap-gutter-xs">
                        {item.options.map((option, optIndex) => {
                          const isPicked = selected === optIndex;
                          const isCorrect = item.correctIndex === optIndex;
                          let optionStyle =
                            "border-light-outline-variant/60 bg-light-surface-container-low/40 text-light-on-surface hover:border-light-primary";

                          if (!submitted && isPicked) {
                            optionStyle =
                              "border-light-primary bg-light-surface-container-low text-light-primary";
                          } else if (submitted && isCorrect) {
                            optionStyle =
                              "border-success bg-success-container/60 text-on-success-container";
                          } else if (submitted && isPicked && !isCorrect) {
                            optionStyle =
                              "border-light-error bg-light-error-container/60 text-light-on-error-container";
                          }

                          return (
                            <button
                              key={option}
                              type="button"
                              onClick={() =>
                                handleSelectOption(item.id, optIndex)
                              }
                              className={`flex items-center justify-between gap-gutter-sm rounded border px-gutter-md py-gutter-sm text-left transition-colors duration-state-change ${optionStyle}`}
                            >
                              <span className="font-body text-body-md">
                                <strong className="mr-2 font-label">
                                  {String.fromCharCode(65 + optIndex)}.
                                </strong>
                                {option}
                              </span>
                              {submitted && isCorrect && (
                                <span
                                  className="material-symbols-outlined text-title-md"
                                  aria-hidden="true"
                                >
                                  check_circle
                                </span>
                              )}
                              {submitted && isPicked && !isCorrect && (
                                <span
                                  className="material-symbols-outlined text-title-md"
                                  aria-hidden="true"
                                >
                                  cancel
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      {submitted && (
                        <div
                          className="flex flex-wrap items-center justify-between gap-gutter-sm rounded border-l-2 border-light-primary bg-light-surface-container-low p-gutter-md"
                        >
                          <p className="font-body text-body-sm text-light-on-surface">
                            <strong className="font-label">Explanation:</strong>{" "}
                            {item.explanation}
                          </p>
                          <Link
                            to={`/workspace/${activeDoc.id}`}
                            className="shrink-0 font-label text-label-sm text-light-primary hover:underline"
                          >
                            Source: {item.citation}
                          </Link>
                        </div>
                      )}
                    </article>
                  );
                })}

              {questions.length > 0 && !submitted && (
                <div className="flex flex-col items-center justify-between gap-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-sm sm:flex-row">
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    <strong className="font-label text-light-on-surface">
                      {answeredCount}
                    </strong>{" "}
                    of {questions.length} questions answered
                  </p>
                  <button
                    type="button"
                    onClick={handleSubmitQuiz}
                    className="inline-flex w-full items-center justify-center gap-gutter-xs rounded bg-light-primary px-gutter-lg py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container sm:w-auto"
                  >
                    <span
                      className="material-symbols-outlined text-title-lg"
                      aria-hidden="true"
                    >
                      fact_check
                    </span>
                    Submit Answers
                  </button>
                </div>
              )}

              {questions.length > 0 && submitted && (() => {
                const accuracy = Math.round(
                  (correctCount / questions.length) * 100,
                );
                const resultLabel =
                  accuracy >= 80
                    ? "Excellent Work!"
                    : accuracy >= 50
                      ? "Good Effort!"
                      : "Keep Practicing!";

                return (
                  <div className="flex flex-col items-center justify-between gap-gutter-md rounded-md border border-light-primary/30 bg-light-surface-container-lowest p-gutter-lg shadow-sm sm:flex-row">
                    <div className="flex items-center gap-gutter-md">
                      <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
                        <span
                          className="material-symbols-outlined text-headline-md"
                          aria-hidden="true"
                        >
                          emoji_events
                        </span>
                      </div>
                      <div className="flex flex-col gap-gutter-xs">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <h3 className="font-headline text-headline-sm text-light-on-surface">
                            {resultLabel}
                          </h3>
                          <span className="rounded-full bg-light-primary/10 px-gutter-sm py-0.5 font-label text-label-sm text-light-primary">
                            {accuracy}% accuracy
                          </span>
                        </div>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          You scored{" "}
                          <strong className="font-label text-light-on-surface">
                            {correctCount} out of {questions.length}
                          </strong>{" "}
                          questions correctly.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleResetQuiz}
                      className="inline-flex w-full shrink-0 items-center justify-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container sm:w-auto"
                    >
                      <span
                        className="material-symbols-outlined text-title-md"
                        aria-hidden="true"
                      >
                        refresh
                      </span>
                      Try Another Quiz
                    </button>
                  </div>
                );
              })()}
            </section>
          </div>
        )}
      </main>
    </AppLayout>
  );
}
