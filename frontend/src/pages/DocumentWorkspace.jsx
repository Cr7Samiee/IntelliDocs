import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@clerk/react";
import AppLayout from "../components/AppLayout";
import MarkdownMessage from "../components/MarkdownMessage";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { getMcqsForDocument, getSummaryForDocument } from "../data/aiContent";
import { FILE_ICONS } from "../data/documents";
import { fetchDocumentContent } from "../services/documents";

const toolbarButton =
  "inline-flex h-8 w-8 items-center justify-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-40";

export default function DocumentWorkspace() {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const { getToken } = useAuth();
  const { documents, preferences } = useWorkspace();

  const workspaceDocument =
    documents.find((item) => item.id === documentId) ?? null;

  const [contentState, setContentState] = useState({
    loading: true,
    error: null,
    data: null,
  });
  const [reloadKey, setReloadKey] = useState(0);

  const [currentZoom, setCurrentZoom] = useState(100);
  const [viewMode, setViewMode] = useState("original");
  const [assistantTab, setAssistantTab] = useState("chat");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizChecked, setQuizChecked] = useState(false);

  const questionInputRef = useRef(null);

  const loadedDocument = contentState.data?.document ?? null;

  const currentDocument =
    workspaceDocument ??
    (loadedDocument
      ? {
          id: loadedDocument.id,
          name: loadedDocument.filename,
          type: (loadedDocument.file_type || "").toUpperCase(),
          status:
            loadedDocument.status === "processed"
              ? "Completed"
              : loadedDocument.status,
        }
      : null);

  const documentName =
    currentDocument?.name || loadedDocument?.filename || "Document";
  const documentType =
    currentDocument?.type ||
    (loadedDocument?.file_type || "").toUpperCase();
  const isPdf = documentType === "PDF";
  const fileUrl = contentState.data?.file_url || null;
  const documentContent = contentState.data?.content || "";

  const summary = getSummaryForDocument(currentDocument);
  const mcqs = getMcqsForDocument(currentDocument, 3, "all");

  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;

    setContentState({ loading: true, error: null, data: null });

    async function loadContent() {
      try {
        const token = await getToken();

        if (!token) {
          throw new Error("Authentication token unavailable.");
        }

        const data = await fetchDocumentContent(token, documentId, {
          signal: controller.signal,
        });

        if (!cancelled) {
          setContentState({ loading: false, error: null, data });
        }
      } catch (error) {
        if (cancelled || error.name === "AbortError") return;

        setContentState({
          loading: false,
          error: error.message || "Unable to load document.",
          data: null,
        });
      }
    }

    loadContent();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [documentId, getToken, reloadKey]);

  useEffect(() => {
    setCurrentZoom(100);
    setViewMode("original");
  }, [documentId]);

  function changeZoom(delta) {
    setCurrentZoom((zoom) => Math.max(70, Math.min(150, zoom + delta)));
  }

  function fillPrompt(text) {
    setAssistantTab("chat");
    setQuestion(text);
    questionInputRef.current?.focus();
  }

  function sendQuestion(event) {
    event.preventDefault();
    const trimmed = question.trim();
    if (!trimmed) return;

    setMessages((prev) => [
      ...prev,
      { id: `ws-user-${Date.now()}`, role: "user", text: trimmed },
    ]);
    setQuestion("");
  }

  const breadcrumb = (
    <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-gutter-xs">
      <Link
        to="/documents"
        className="shrink-0 font-body text-body-md text-light-on-surface-variant hover:text-light-primary"
      >
        My Documents
      </Link>
      <span
        className="material-symbols-outlined shrink-0 text-title-md text-light-on-surface-variant"
        aria-hidden="true"
      >
        chevron_right
      </span>
      <span className="truncate font-title text-title-sm text-light-on-surface">
        {documentName}
      </span>
    </nav>
  );

  return (
    <AppLayout breadcrumb={breadcrumb}>
      <main className="grid flex-1 grid-cols-1 items-stretch gap-gutter-lg p-gutter-md lg:grid-cols-12 lg:p-gutter-lg">
        <section
          aria-label="Document viewer"
          className="flex min-h-[70vh] flex-col overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant/60 bg-light-surface-container-low/60 px-gutter-md py-gutter-sm">
            <div className="flex min-w-0 items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined shrink-0 text-title-lg text-light-primary"
                aria-hidden="true"
              >
                {FILE_ICONS[documentType] ?? "description"}
              </span>
              <div className="min-w-0">
                <h1 className="truncate font-title text-title-sm text-light-on-surface">
                  {documentName}
                </h1>
                {documentType && (
                  <p className="font-mono text-mono-sm uppercase text-light-on-surface-variant">
                    {documentType}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap shrink-0 items-center gap-gutter-sm">
              {isPdf && fileUrl && !contentState.loading && !contentState.error && (
                <div
                  role="group"
                  aria-label="PDF view mode"
                  className="inline-flex items-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xs"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode("original")}
                    aria-pressed={viewMode === "original"}
                    className={`rounded-sm px-gutter-sm py-gutter-xs font-label text-label-sm ${
                      viewMode === "original"
                        ? "bg-light-surface-container-low text-light-primary"
                        : "text-light-on-surface-variant hover:text-light-on-surface"
                    }`}
                  >
                    Original PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("text")}
                    aria-pressed={viewMode === "text"}
                    className={`rounded-sm px-gutter-sm py-gutter-xs font-label text-label-sm ${
                      viewMode === "text"
                        ? "bg-light-surface-container-low text-light-primary"
                        : "text-light-on-surface-variant hover:text-light-on-surface"
                    }`}
                  >
                    Extracted Text
                  </button>
                </div>
              )}

              {!(isPdf && fileUrl && viewMode === "original") && (
                <div className="flex items-center gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => changeZoom(-10)}
                    aria-label="Zoom out"
                    className={toolbarButton}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      remove
                    </span>
                  </button>
                  <span className="px-gutter-xs font-mono text-mono-sm tabular-nums text-light-on-surface">
                    {currentZoom}%
                  </span>
                  <button
                    type="button"
                    onClick={() => changeZoom(10)}
                    aria-label="Zoom in"
                    className={toolbarButton}
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      add
                    </span>
                  </button>
                </div>
              )}

              {fileUrl && (
                <a
                  href={fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-md text-light-primary hover:bg-light-surface-container-low"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    open_in_new
                  </span>
                  Original File
                </a>
              )}
            </div>
          </div>

          <div className="flex flex-1 flex-col bg-light-surface-container/50">
            {contentState.loading ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-1 flex-col items-center justify-center gap-gutter-md p-gutter-xl text-center"
              >
                <span
                  className="h-8 w-8 animate-spin rounded-full border-4 border-light-surface-container border-t-light-primary"
                  aria-hidden="true"
                />
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Loading document...
                </p>
              </div>
            ) : contentState.error ? (
              <div
                role="alert"
                className="flex flex-1 flex-col items-center justify-center gap-gutter-md p-gutter-xl text-center"
              >
                <span
                  className="material-symbols-outlined text-headline-md text-light-error"
                  aria-hidden="true"
                >
                  error
                </span>
                <div className="flex max-w-sm flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Could not load this document
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    {contentState.error}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setReloadKey((key) => key + 1)}
                  className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    refresh
                  </span>
                  <span className="font-label text-label-md">Retry</span>
                </button>
              </div>
            ) : isPdf && fileUrl && viewMode === "original" ? (
              <iframe
                key={fileUrl}
                title={documentName}
                src={`${fileUrl}#view=FitH`}
                className="min-h-[70vh] w-full flex-1 bg-white"
              />
            ) : (
              <div className="flex-1 overflow-auto p-gutter-lg">
                <article
                  style={{
                    transform: `scale(${currentZoom / 100})`,
                    transformOrigin: "top center",
                  }}
                  className="mx-auto flex h-fit w-full max-w-3xl flex-col gap-gutter-md rounded border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-sm transition-transform duration-150"
                >
                  <div className="flex items-center justify-between gap-gutter-sm border-b border-light-outline-variant/40 pb-gutter-sm">
                    <span className="truncate font-mono text-mono-sm text-light-on-surface-variant">
                      {documentName.toUpperCase()} · {documentType || "FILE"}
                    </span>
                    <span className="shrink-0 font-mono text-mono-sm text-light-on-surface-variant">
                      Extracted Content
                    </span>
                  </div>

                  {documentContent.trim() ? (
                    documentType === "MD" ? (
                      <MarkdownMessage text={documentContent} />
                    ) : (
                      <p className="whitespace-pre-wrap text-pretty font-body text-body-md leading-relaxed text-light-on-surface">
                        {documentContent}
                      </p>
                    )
                  ) : (
                    <div className="flex flex-col items-center gap-gutter-sm py-gutter-xl text-center">
                      <span
                        className="material-symbols-outlined text-headline-md text-light-on-surface-variant"
                        aria-hidden="true"
                      >
                        draft
                      </span>
                      <p className="font-body text-body-md text-light-on-surface-variant">
                        No extracted text is available for this document yet. Try re-indexing it.
                      </p>
                    </div>
                  )}
                </article>
              </div>
            )}
          </div>
        </section>

        <section
          aria-label="AI Assistant"
          className="flex flex-col justify-between overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm lg:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant/60 bg-light-surface-container-low/60 px-gutter-md py-gutter-sm">
            <div className="flex items-center gap-gutter-xs">
              <span
                className="material-symbols-outlined text-title-lg text-light-primary"
                aria-hidden="true"
              >
                chat_spark
              </span>
              <h2 className="font-title text-title-sm text-light-on-surface">AI Assistant</h2>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => navigate(`/chat?doc=${documentId}`)}
                className="rounded bg-light-primary px-gutter-sm py-gutter-xs text-light-on-primary"
              >
                <span className="font-label text-label-md">Full Chat</span>
              </button>
              <button
                type="button"
                onClick={() => setAssistantTab("chat")}
                className={`rounded border px-gutter-sm py-gutter-xs font-label text-label-md ${
                  assistantTab === "chat"
                    ? "border-light-primary bg-light-surface-container-low text-light-primary"
                    : "border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                }`}
              >
                Q&amp;A
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssistantTab("summary");
                  showToast(`Showing summary for ${documentName}.`);
                }}
                className={`rounded border px-gutter-sm py-gutter-xs font-label text-label-md ${
                  assistantTab === "summary"
                    ? "border-light-primary bg-light-surface-container-low text-light-primary"
                    : "border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                }`}
              >
                Summarize
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssistantTab("mcqs");
                  showToast(`Generated ${mcqs.length} MCQs for ${documentName}.`);
                }}
                className={`rounded border px-gutter-sm py-gutter-xs font-label text-label-md ${
                  assistantTab === "mcqs"
                    ? "border-light-primary bg-light-surface-container-low text-light-primary"
                    : "border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low"
                }`}
              >
                MCQs
              </button>
            </div>
          </div>

          {assistantTab === "chat" && (
            <>
              <div className="flex flex-1 flex-col gap-gutter-md overflow-y-auto p-gutter-md">
                {messages.length === 0 && (
                  <p className="font-body text-body-sm text-light-on-surface-variant">
                    Ask a question about this document, or open Full Chat for citations.
                  </p>
                )}
                {messages.map((msg) => (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-md bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary">
                      <p className="whitespace-pre-wrap font-body text-body-md">{msg.text}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md">
                <div className="flex flex-wrap gap-gutter-xs">
                  <button
                    type="button"
                    onClick={() => fillPrompt("What embedding model is used?")}
                    className="rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-sm py-gutter-xs text-light-on-surface-variant transition-colors duration-state-change hover:text-light-primary"
                  >
                    <span className="font-label text-label-md">What embedding model is used?</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fillPrompt("Explain the key findings")}
                    className="rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-sm py-gutter-xs text-light-on-surface-variant transition-colors duration-state-change hover:text-light-primary"
                  >
                    <span className="font-label text-label-md">Explain the key findings</span>
                  </button>
                </div>

                <form onSubmit={sendQuestion} className="flex items-center gap-gutter-sm">
                  <input
                    ref={questionInputRef}
                    type="text"
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    aria-label="Ask a question about this document"
                    placeholder="Ask a question about this document..."
                    className="flex-1 rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
                  />
                  <button
                    type="submit"
                    aria-label="Send message"
                    className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary transition-colors duration-state-change hover:bg-light-primary-container"
                  >
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      send
                    </span>
                  </button>
                </form>
              </div>
            </>
          )}

          {assistantTab === "summary" && summary && (
            <div className="flex flex-1 flex-col gap-gutter-md overflow-y-auto p-gutter-md">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  Document Summary
                </h3>
                <Link
                  to={`/summaries?doc=${documentId}`}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Open Full View
                </Link>
              </div>
              <p className="font-body text-body-md text-light-on-surface">{summary.executive}</p>
              <ul className="flex flex-col gap-gutter-xs">
                {summary.bullets.map((point) => (
                  <li
                    key={point}
                    className="rounded border border-light-outline-variant/40 bg-light-surface-container-low/60 p-gutter-sm font-body text-body-sm text-light-on-surface"
                  >
                    {point}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {assistantTab === "mcqs" && (
            <div className="flex flex-1 flex-col gap-gutter-md overflow-y-auto p-gutter-md">
              <div className="flex items-center justify-between">
                <h3 className="font-headline text-headline-sm text-light-on-surface">
                  Quick Practice Quiz
                </h3>
                <Link
                  to={`/mcqs?doc=${documentId}`}
                  className="font-label text-label-md text-light-primary hover:underline"
                >
                  Open Full Quiz
                </Link>
              </div>
              {mcqs.map((item, idx) => (
                <div
                  key={item.id}
                  className="flex flex-col gap-gutter-xs rounded border border-light-outline-variant/50 bg-light-surface-container-low/40 p-gutter-sm"
                >
                  <p className="font-title text-title-sm text-light-on-surface">
                    {idx + 1}. {item.question}
                  </p>
                  <div className="flex flex-col gap-1">
                    {item.options.map((opt, optIdx) => {
                      const picked = quizAnswers[item.id] === optIdx;
                      const correct = item.correctIndex === optIdx;
                      let cls =
                        "border-light-outline-variant/50 bg-light-surface-container-lowest text-light-on-surface";
                      if (!quizChecked && picked) {
                        cls = "border-light-primary bg-light-surface-container-low text-light-primary";
                      } else if (quizChecked && correct) {
                        cls = "border-success bg-success-container text-on-success-container";
                      } else if (quizChecked && picked && !correct) {
                        cls = "border-light-error bg-light-error-container text-light-on-error-container";
                      }
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            if (!quizChecked) {
                              setQuizAnswers((prev) => ({ ...prev, [item.id]: optIdx }));
                            }
                          }}
                          className={`rounded border px-gutter-sm py-1 text-left font-body text-body-sm ${cls}`}
                        >
                          {String.fromCharCode(65 + optIdx)}. {opt}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setQuizChecked(true)}
                  className="rounded bg-light-primary px-gutter-md py-gutter-xs font-label text-label-md text-light-on-primary"
                >
                  Check Answers
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuizAnswers({});
                    setQuizChecked(false);
                  }}
                  className="rounded border border-light-outline-variant px-gutter-md py-gutter-xs font-label text-label-md text-light-on-surface"
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </AppLayout>
  );
}
