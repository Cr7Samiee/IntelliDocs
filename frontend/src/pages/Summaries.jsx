import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { getSummaryForDocument } from "../data/aiContent";
import { FILE_ICONS } from "../data/documents";

const FORMAT_OPTIONS = [
  { id: "executive", label: "Executive Overview", icon: "subject" },
  { id: "bullets", label: "Key Takeaways", icon: "format_list_bulleted" },
  { id: "detailed", label: "Section Breakdown", icon: "view_agenda" },
];

export default function Summaries() {
  const showToast = useToast();
  const [searchParams] = useSearchParams();
  const { documents, preferences } = useWorkspace();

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
  const [format, setFormat] = useState(preferences.ai.defaultSummaryFormat ?? "executive");
  const [isGenerating, setIsGenerating] = useState(false);

  const activeDoc =
    indexedDocuments.find((doc) => doc.id === selectedDocId) ?? indexedDocuments[0] ?? null;

  const summary = useMemo(() => getSummaryForDocument(activeDoc), [activeDoc]);

  function handleRegenerate() {
    if (!activeDoc) return;
    setIsGenerating(true);
    window.setTimeout(() => {
      setIsGenerating(false);
      showToast(`Generated ${format} summary for ${activeDoc.name}.`);
    }, 450);
  }

  function buildMarkdownText() {
    if (!activeDoc || !summary) return "";
    const bullets = summary.bullets.map((item) => `- ${item}`).join("\n");
    const sections = summary.sections
      .map((sec) => `### ${sec.heading}\n${sec.body} (${sec.citation})`)
      .join("\n\n");
    return `# Summary: ${activeDoc.name}\n\n## Executive Overview\n${summary.executive}\n\n## Key Takeaways\n${bullets}\n\n## Section Breakdown\n${sections}\n`;
  }

  async function handleCopy() {
    const text = buildMarkdownText();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Summary copied to clipboard.");
    } catch {
      showToast("Clipboard unavailable in this browser context.");
    }
  }

  function handleDownload() {
    const text = buildMarkdownText();
    if (!text || !activeDoc) return;
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${activeDoc.name.replace(/\.[^.]+$/, "")}-summary.md`;
    link.click();
    URL.revokeObjectURL(url);
    showToast("Downloaded Markdown summary.");
  }

  return (
    <AppLayout title="Summaries">
      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-gutter-xl p-gutter-lg lg:p-page-margin">
        <header className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              AI Document Summaries
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Distill indexed documents into executive briefs, takeaways, and cited section notes.
            </p>
          </div>
          {activeDoc && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  content_copy
                </span>
                Copy
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  download
                </span>
                Export .md
              </button>
              <button
                type="button"
                onClick={handleRegenerate}
                disabled={isGenerating}
                className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  auto_awesome
                </span>
                {isGenerating ? "Summarizing..." : "Regenerate"}
              </button>
            </div>
          )}
        </header>

        {!activeDoc ? (
          <div className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
            <span className="material-symbols-outlined text-headline-lg text-light-primary" aria-hidden="true">
              summarize
            </span>
            <h2 className="font-headline text-headline-sm text-light-on-surface">
              No indexed documents available
            </h2>
            <p className="max-w-md font-body text-body-md text-light-on-surface-variant">
              Upload and index a document in My Documents to generate AI summaries.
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
            <aside className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm lg:col-span-4">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="summary-doc-select"
                  className="font-label text-label-md text-light-on-surface"
                >
                  Source Document
                </label>
                <select
                  id="summary-doc-select"
                  value={activeDoc.id}
                  onChange={(e) => setSelectedDocId(e.target.value)}
                  className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                >
                  {indexedDocuments.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-light-on-surface">
                  Summary Format
                </span>
                <div className="flex flex-col gap-gutter-xs">
                  {FORMAT_OPTIONS.map((option) => {
                    const active = format === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setFormat(option.id)}
                        className={`flex items-center gap-gutter-sm rounded border px-gutter-md py-gutter-sm text-left transition-colors duration-state-change ${
                          active
                            ? "border-light-primary bg-light-surface-container-low text-light-primary"
                            : "border-light-outline-variant/50 text-light-on-surface-variant hover:bg-light-surface-container-low/50 hover:text-light-on-surface"
                        }`}
                      >
                        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                          {option.icon}
                        </span>
                        <span className="font-label text-label-md">{option.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-md">
                <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Key Concepts
                </span>
                <div className="flex flex-wrap gap-gutter-xs">
                  {summary.concepts.map((concept) => (
                    <span
                      key={concept}
                      className="rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-md text-light-primary"
                    >
                      {concept}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant/40 pt-gutter-md">
                <Link
                  to={`/workspace/${activeDoc.id}`}
                  className="inline-flex items-center justify-between rounded bg-light-surface-container-low px-gutter-md py-gutter-sm font-label text-label-md text-light-primary transition-colors duration-state-change hover:bg-light-surface-variant"
                >
                  <span>Open in Workspace</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    open_in_new
                  </span>
                </Link>
                <Link
                  to={`/chat?doc=${activeDoc.id}`}
                  className="inline-flex items-center justify-between rounded border border-light-outline-variant/60 px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-container-low"
                >
                  <span>Ask AI about this doc</span>
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    chat_spark
                  </span>
                </Link>
              </div>
            </aside>

            <article className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl shadow-sm lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      {FILE_ICONS[activeDoc.type] ?? "description"}
                    </span>
                  </span>
                  <div>
                    <h2 className="font-title text-title-md text-light-on-surface">
                      {activeDoc.name}
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {summary.readingTime} · {summary.chunksAnalyzed} indexed chunks analyzed
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-success-container px-gutter-sm py-gutter-xs font-label text-label-md text-on-success-container">
                  Grounded Summary
                </span>
              </div>

              {(format === "executive" || format === "detailed") && (
                <section className="flex flex-col gap-gutter-sm">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Executive Overview
                  </h3>
                  <p className="text-pretty font-body text-body-lg text-light-on-surface">
                    {summary.executive}
                  </p>
                </section>
              )}

              {(format === "bullets" || format === "executive") && (
                <section className="flex flex-col gap-gutter-sm">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Key Takeaways
                  </h3>
                  <ul className="flex flex-col gap-gutter-sm">
                    {summary.bullets.map((point) => (
                      <li
                        key={point}
                        className="flex items-start gap-gutter-sm rounded border border-light-outline-variant/40 bg-light-surface-container-low/50 p-gutter-md"
                      >
                        <span
                          className="material-symbols-outlined mt-0.5 shrink-0 text-title-md text-light-primary"
                          aria-hidden="true"
                        >
                          check_circle
                        </span>
                        <span className="font-body text-body-md text-light-on-surface">
                          {point}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {(format === "detailed" || format === "bullets") && (
                <section className="flex flex-col gap-gutter-md">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Section Breakdown
                  </h3>
                  <div className="flex flex-col gap-gutter-md">
                    {summary.sections.map((section) => (
                      <div
                        key={section.heading}
                        className="flex flex-col gap-gutter-xs rounded border-l-2 border-light-primary bg-light-surface-container-low/60 p-gutter-md"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                          <h4 className="font-title text-title-sm text-light-on-surface">
                            {section.heading}
                          </h4>
                          <Link
                            to={`/workspace/${activeDoc.id}`}
                            className="rounded border border-light-primary/40 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-sm text-light-primary hover:bg-light-primary hover:text-light-on-primary"
                          >
                            {section.citation}
                          </Link>
                        </div>
                        <p className="font-body text-body-md text-light-on-surface-variant">
                          {section.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </article>
          </div>
        )}
      </main>
    </AppLayout>
  );
}
