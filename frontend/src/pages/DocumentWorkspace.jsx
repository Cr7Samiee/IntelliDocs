import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { getMcqsForDocument, getSummaryForDocument } from "../data/aiContent";
import { FILE_ICONS } from "../data/documents";

const toolbarButton =
  "inline-flex h-8 w-8 items-center justify-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface";

const FALLBACK_DOCUMENT = {
  id: "enterprise-rag-architecture",
  name: "Enterprise_RAG_Architecture_v2.pdf",
  type: "PDF",
  size: "4.2 MB",
  date: "Dec 12, 2026",
  status: "Completed",
};

function SourceButton({ icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center gap-gutter-xs rounded border border-light-primary/40 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-light-primary transition-colors duration-state-change hover:bg-light-primary hover:text-light-on-primary"
    >
      <span className="material-symbols-outlined text-title-md" aria-hidden="true">
        {icon}
      </span>
      <span className="font-label text-label-md">{label}</span>
    </button>
  );
}

const INITIAL_WORKSPACE_MESSAGES = [
  {
    id: "ws-user-1",
    role: "user",
    text: "How does supervised learning improve retrieval in this paper?",
  },
  {
    id: "ws-assistant-1",
    role: "assistant",
    text: "“Supervised learning is a machine learning approach where models learn from labeled training data.” In this pipeline, paired query-passage examples fine-tune the bi-encoder so semantically related chunks cluster closer in cosine space, boosting top-5 recall by 18.4%.",
    citation: { targetId: "section-2-1", pageNumber: 4, icon: "menu_book", label: "Source: Page 4, Section 2.1" },
  },
  {
    id: "ws-user-2",
    role: "user",
    text: "Which chunking strategy achieved the highest recall?",
  },
  {
    id: "ws-assistant-2",
    role: "assistant",
    text: "Semantic chunking with a 15% overlap achieved 92.6% Recall@5 at 29 ms latency, outperforming fixed 512-token windows (81.2%).",
    citation: { targetId: "table-2-1", pageNumber: 4, icon: "table_chart", label: "Source: Page 4, Table 2.1" },
  },
];

export default function DocumentWorkspace() {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const { documents, preferences } = useWorkspace();

  const document = useMemo(
    () =>
      documents.find((item) => item.id === documentId) ??
      documents[0] ??
      FALLBACK_DOCUMENT,
    [documents, documentId],
  );

  const [currentPage, setCurrentPage] = useState(4);
  const [currentZoom, setCurrentZoom] = useState(100);
  const [assistantTab, setAssistantTab] = useState("chat");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState(INITIAL_WORKSPACE_MESSAGES);
  const [highlighted, setHighlighted] = useState(null);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizChecked, setQuizChecked] = useState(false);

  const questionInputRef = useRef(null);
  const sectionRef = useRef(null);
  const tableRef = useRef(null);
  const highlightTimerRef = useRef(null);

  const summary = useMemo(() => getSummaryForDocument(document), [document]);
  const mcqs = useMemo(() => getMcqsForDocument(document, 3, "all"), [document]);

  useEffect(() => () => window.clearTimeout(highlightTimerRef.current), []);

  function changePage(delta) {
    setCurrentPage((page) => Math.max(1, Math.min(18, page + delta)));
  }

  function changeZoom(delta) {
    setCurrentZoom((zoom) => Math.max(70, Math.min(150, zoom + delta)));
  }

  function highlightCitation(targetId, pageNumber) {
    setCurrentPage(pageNumber);
    const target = targetId === "section-2-1" ? sectionRef.current : tableRef.current;
    target?.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlighted(targetId);
    window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => setHighlighted(null), 1800);
    showToast(`Jumped to Page ${pageNumber} citation.`);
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

    const replyText =
      preferences.ai.responseStyle === "concise"
        ? `Based on ${document.name} (Page ${currentPage}), semantic chunking paired with pgvector top-${preferences.ai.topK} similarity search surfaces the most grounded context for "${trimmed}".`
        : `From ${document.name} (Page ${currentPage}): Retrieving the top ${preferences.ai.topK} chunks indicates that dense bi-encoder embeddings stored in pgvector preserve technical terminology and section structure when answering "${trimmed}".`;

    setMessages((prev) => [
      ...prev,
      { id: `ws-user-${Date.now()}`, role: "user", text: trimmed },
      {
        id: `ws-assistant-${Date.now() + 1}`,
        role: "assistant",
        text: replyText,
        citation: {
          targetId: "section-2-1",
          pageNumber: 4,
          icon: "menu_book",
          label: "Source: Page 4, Section 2.1",
        },
      },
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
        {document.name}
      </span>
    </nav>
  );

  return (
    <AppLayout breadcrumb={breadcrumb}>
      <main className="grid flex-1 grid-cols-1 items-stretch gap-gutter-lg p-gutter-md lg:grid-cols-12 lg:p-gutter-lg">
        <section
          aria-label="Document viewer"
          className="flex flex-col overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant/60 bg-light-surface-container-low/60 px-gutter-md py-gutter-sm">
            <div className="flex min-w-0 items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined shrink-0 text-title-lg text-light-primary"
                aria-hidden="true"
              >
                {FILE_ICONS[document.type] ?? "picture_as_pdf"}
              </span>
              <h1 className="truncate font-title text-title-sm text-light-on-surface">
                {document.name}
              </h1>
            </div>

            <div className="flex shrink-0 items-center gap-gutter-md">
              <div className="flex items-center gap-gutter-xs">
                <button
                  type="button"
                  onClick={() => changePage(-1)}
                  aria-label="Previous page"
                  className={toolbarButton}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chevron_left
                  </span>
                </button>
                <span className="px-gutter-xs font-body text-body-sm tabular-nums text-light-on-surface-variant">
                  Page {currentPage} of 18
                </span>
                <button
                  type="button"
                  onClick={() => changePage(1)}
                  aria-label="Next page"
                  className={toolbarButton}
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </div>

              <div className="h-5 w-px bg-light-outline-variant/60" aria-hidden="true" />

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
            </div>
          </div>

          <div className="flex flex-1 justify-center overflow-auto bg-light-surface-container/50 p-gutter-lg">
            <article
              style={{
                transform: `scale(${currentZoom / 100})`,
                transformOrigin: "top center",
              }}
              className="flex h-fit w-full max-w-2xl flex-col gap-gutter-md rounded border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-sm transition-transform duration-150"
            >
              <div className="flex items-center justify-between border-b border-light-outline-variant/40 pb-gutter-sm">
                <span className="truncate font-mono text-mono-sm text-light-on-surface-variant">
                  {document.name.toUpperCase()} · {document.type}
                </span>
                <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant">
                  {currentPage}
                </span>
              </div>

              {currentPage === 4 ? (
                <>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    2. Retrieval &amp; Embedding Pipeline
                  </h2>
                  <p className="text-pretty font-body text-body-md text-light-on-surface">
                    Modern Retrieval-Augmented Generation (RAG) systems decouple parametric model
                    memory from verifiable domain knowledge. Rather than relying solely on
                    pre-trained weights, queries are embedded into a dense vector space and matched
                    against indexed document chunks stored in pgvector.
                  </p>

                  <div
                    ref={sectionRef}
                    className={`flex flex-col gap-gutter-xs rounded border-l-2 border-light-primary bg-light-surface-container-low p-gutter-md transition-colors duration-state-change ${
                      highlighted === "section-2-1" ? "ring-2 ring-light-primary" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-gutter-sm">
                      <h3 className="font-title text-title-md text-light-primary">
                        Section 2.1: Supervised Fine-Tuning for Dense Retrieval
                      </h3>
                      <span className="rounded-full border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-sm text-light-primary">
                        Cited Passage
                      </span>
                    </div>
                    <p className="text-pretty font-body text-body-md text-light-on-surface">
                      Supervised learning is a machine learning approach where models learn from
                      labeled training data. In our retrieval pipeline, paired query-passage
                      examples fine-tune the bi-encoder so semantically related technical chunks
                      cluster closer in cosine space, improving top-5 recall by 18.4% over
                      zero-shot baselines.
                    </p>
                  </div>

                  <div
                    ref={tableRef}
                    className={`flex flex-col gap-gutter-sm rounded border border-light-outline-variant/60 p-gutter-md transition-shadow duration-state-change ${
                      highlighted === "table-2-1" ? "ring-2 ring-light-primary" : ""
                    }`}
                  >
                    <h3 className="font-title text-title-sm text-light-on-surface">
                      Table 2.1: Chunking Strategy Benchmarks (512-Token Window)
                    </h3>
                    <div className="grid grid-cols-3 gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-sm text-body-sm">
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Strategy
                      </span>
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Recall@5
                      </span>
                      <span className="font-label text-label-md text-light-on-surface-variant">
                        Latency
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface">
                        Fixed 512 tokens
                      </span>
                      <span className="font-body text-body-sm tabular-nums text-light-on-surface">
                        81.2%
                      </span>
                      <span className="font-body text-body-sm tabular-nums text-light-on-surface">
                        24 ms
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface">
                        Semantic + 15% overlap
                      </span>
                      <span className="font-body text-body-sm font-semibold tabular-nums text-light-primary">
                        92.6%
                      </span>
                      <span className="font-body text-body-sm tabular-nums text-light-on-surface">
                        29 ms
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <h2 className="font-headline text-headline-md text-light-on-surface">
                    Page {currentPage}: Extracted Section Preview
                  </h2>
                  <p className="text-pretty font-body text-body-md text-light-on-surface">
                    {summary?.executive}
                  </p>
                  <div className="flex flex-col gap-gutter-sm rounded border border-light-outline-variant/50 bg-light-surface-container-low p-gutter-md">
                    <h3 className="font-title text-title-sm text-light-primary">
                      Key Indexed Passages (Page {currentPage})
                    </h3>
                    <ul className="flex list-disc flex-col gap-gutter-xs pl-5 font-body text-body-md text-light-on-surface">
                      {summary?.bullets.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </>
              )}
            </article>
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
                onClick={() => navigate(`/chat?doc=${document.id}`)}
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
                  showToast(`Showing summary for ${document.name}.`);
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
                  showToast(`Generated ${mcqs.length} MCQs for ${document.name}.`);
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
                {messages.map((msg) =>
                  msg.role === "user" ? (
                    <div key={msg.id} className="flex justify-end">
                      <div className="max-w-[85%] rounded-md bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary">
                        <p className="font-body text-body-md">{msg.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div key={msg.id} className="flex flex-col items-start gap-gutter-xs">
                      <div className="flex max-w-[92%] flex-col gap-gutter-sm rounded-md border border-light-outline-variant/50 bg-light-surface-container-low p-gutter-md">
                        <p className="text-pretty font-body text-body-md text-light-on-surface">
                          {msg.text}
                        </p>
                        {preferences.ai.showCitations && msg.citation && (
                          <div className="self-start">
                            <SourceButton
                              icon={msg.citation.icon}
                              label={msg.citation.label}
                              onClick={() =>
                                highlightCitation(msg.citation.targetId, msg.citation.pageNumber)
                              }
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ),
                )}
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
                  to={`/summaries?doc=${document.id}`}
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
                  to={`/mcqs?doc=${document.id}`}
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
