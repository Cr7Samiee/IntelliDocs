import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { getMcqsForDocument } from "../data/aiContent";

export default function McqGenerator() {
  const showToast = useToast();
  const [searchParams] = useSearchParams();
  const { documents, documentsLoading, preferences } = useWorkspace();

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
    preferences.ai.defaultMcqCount ?? 5,
  );
  const [difficulty, setDifficulty] = useState("all");
  const [answers, setAnswers] = useState({});
  const [submitted, setSubmitted] = useState(false);

  const activeDoc =
    indexedDocuments.find((doc) => doc.id === selectedDocId) ?? indexedDocuments[0] ?? null;

  const questions = useMemo(
    () => getMcqsForDocument(activeDoc, questionCount, difficulty),
    [activeDoc, questionCount, difficulty],
  );

  const answeredCount = questions.filter((q) => answers[q.id] !== undefined).length;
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
  }

  function handleResetQuiz() {
    setAnswers({});
    setSubmitted(false);
    showToast("Quiz reset. Ready for another attempt.");
  }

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
      <main className="scrollbar-subtle mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col gap-gutter-xl overflow-y-auto p-gutter-lg lg:p-page-margin">
        <header className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              MCQ Quiz Generator
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Generate citation-grounded practice quizzes directly from your indexed documents.
            </p>
          </div>
          {activeDoc && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleResetQuiz}
                className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  refresh
                </span>
                Reset Quiz
              </button>
              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  fact_check
                </span>
                Check Answers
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
              Upload and index a document in My Documents to generate practice questions.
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
            <aside className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-sm lg:col-span-4">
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
                <label
                  htmlFor="mcq-count-select"
                  className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  Question Count
                </label>
                <Select
                  id="mcq-count-select"
                  value={questionCount}
                  onChange={(e) => {
                    setQuestionCount(Number(e.target.value));
                    setAnswers({});
                    setSubmitted(false);
                  }}
                  wrapperClassName="w-full"
                  className="w-full"
                >
                  <option value={3}>3 Questions</option>
                  <option value={5}>5 Questions</option>
                  <option value={10}>10 Questions</option>
                </Select>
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
                      {Math.round((correctCount / questions.length) * 100)}% accuracy
                    </p>
                  </div>
                )}
              </div>
            </aside>

            <section className="flex flex-col gap-gutter-md lg:col-span-8">
              {questions.map((item, qIndex) => {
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
                            onClick={() => handleSelectOption(item.id, optIndex)}
                            className={`flex items-center justify-between gap-gutter-sm rounded border px-gutter-md py-gutter-sm text-left transition-colors duration-state-change ${optionStyle}`}
                          >
                            <span className="font-body text-body-md">
                              <strong className="mr-2 font-label">
                                {String.fromCharCode(65 + optIndex)}.
                              </strong>
                              {option}
                            </span>
                            {submitted && isCorrect && (
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                check_circle
                              </span>
                            )}
                            {submitted && isPicked && !isCorrect && (
                              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                cancel
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    {submitted && (
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm rounded border-l-2 border-light-primary bg-light-surface-container-low p-gutter-md">
                        <p className="font-body text-body-sm text-light-on-surface">
                          <strong className="font-label">Explanation:</strong> {item.explanation}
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
            </section>
          </div>
        )}
      </main>
    </AppLayout>
  );
}
