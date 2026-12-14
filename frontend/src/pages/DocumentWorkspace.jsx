import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import { useToast } from "../components/useToast";
import { getDocument } from "../data/documents";

const toolbarButton =
  "inline-flex h-8 w-8 items-center justify-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface";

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

export default function DocumentWorkspace() {
  const { documentId } = useParams();
  const navigate = useNavigate();
  const showToast = useToast();
  const document = getDocument(documentId) ?? getDocument("enterprise-rag-architecture");

  const [currentPage, setCurrentPage] = useState(4);
  const [currentZoom, setCurrentZoom] = useState(100);
  const [question, setQuestion] = useState("");
  const [highlighted, setHighlighted] = useState(null);
  const questionInputRef = useRef(null);
  const sectionRef = useRef(null);
  const tableRef = useRef(null);
  const highlightTimerRef = useRef(null);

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
    setQuestion(text);
    questionInputRef.current?.focus();
  }

  function sendQuestion(event) {
    event.preventDefault();
    if (!question.trim()) return;
    showToast(`Retrieving chunks for: "${question.trim()}"`);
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
                picture_as_pdf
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

          <div className="flex flex-1 justify-center bg-light-surface-container/50 p-gutter-lg">
            <article className="flex w-full max-w-2xl flex-col gap-gutter-md rounded border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-sm">
              <div className="flex items-center justify-between border-b border-light-outline-variant/40 pb-gutter-sm">
                <span className="font-mono text-mono-sm text-light-on-surface-variant">
                  INTELLIDOCS TECHNICAL REPORT · 2026
                </span>
                <span className="font-mono text-mono-sm tabular-nums text-light-on-surface-variant">
                  4
                </span>
              </div>

              <h2 className="font-headline text-headline-md text-light-on-surface">
                2. Retrieval &amp; Embedding Pipeline
              </h2>
              <p className="text-pretty font-body text-body-md text-light-on-surface">
                Modern Retrieval-Augmented Generation (RAG) systems decouple parametric model memory
                from verifiable domain knowledge. Rather than relying solely on pre-trained weights,
                queries are embedded into a dense vector space and matched against indexed document
                chunks stored in pgvector.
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
                  Supervised learning is a machine learning approach where models learn from labeled
                  training data. In our retrieval pipeline, paired query-passage examples fine-tune
                  the bi-encoder so semantically related technical chunks cluster closer in cosine
                  space, improving top-5 recall by 18.4% over zero-shot baselines.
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
            <div className="flex items-center gap-gutter-xs">
              <button
                type="button"
                onClick={() => navigate("/chat")}
                className="rounded bg-light-primary px-gutter-sm py-gutter-xs text-light-on-primary"
              >
                <span className="font-label text-label-md">Ask AI</span>
              </button>
              <button
                type="button"
                onClick={() => showToast("Generating structured summary for this PDF...")}
                className="rounded border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span className="font-label text-label-md">Summarize</span>
              </button>
              <button
                type="button"
                onClick={() => showToast("Generating 5 MCQs from this document...")}
                className="rounded border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span className="font-label text-label-md">Generate MCQs</span>
              </button>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-gutter-md overflow-y-auto p-gutter-md">
            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-md bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary">
                <p className="font-body text-body-md">
                  How does supervised learning improve retrieval in this paper?
                </p>
              </div>
            </div>

            <div className="flex flex-col items-start gap-gutter-xs">
              <div className="flex max-w-[92%] flex-col gap-gutter-sm rounded-md border border-light-outline-variant/50 bg-light-surface-container-low p-gutter-md">
                <p className="text-pretty font-body text-body-md text-light-on-surface">
                  “Supervised learning is a machine learning approach where models learn from
                  labeled training data.” In this pipeline, paired query-passage examples fine-tune
                  the bi-encoder so semantically related chunks cluster closer in cosine space,
                  boosting top-5 recall by 18.4%.
                </p>
                <div className="self-start">
                  <SourceButton
                    icon="menu_book"
                    label="Source: Page 4, Section 2.1"
                    onClick={() => highlightCitation("section-2-1", 4)}
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <div className="max-w-[85%] rounded-md bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary">
                <p className="font-body text-body-md">
                  Which chunking strategy achieved the highest recall?
                </p>
              </div>
            </div>

            <div className="flex flex-col items-start gap-gutter-xs">
              <div className="flex max-w-[92%] flex-col gap-gutter-sm rounded-md border border-light-outline-variant/50 bg-light-surface-container-low p-gutter-md">
                <p className="text-pretty font-body text-body-md text-light-on-surface">
                  Semantic chunking with a 15% overlap achieved 92.6% Recall@5 at 29 ms latency,
                  outperforming fixed 512-token windows (81.2%).
                </p>
                <div className="self-start">
                  <SourceButton
                    icon="table_chart"
                    label="Source: Page 4, Table 2.1"
                    onClick={() => highlightCitation("table-2-1", 4)}
                  />
                </div>
              </div>
            </div>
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
        </section>
      </main>
    </AppLayout>
  );
}
