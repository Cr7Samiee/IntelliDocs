import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import MarkdownMessage from "../components/MarkdownMessage";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { apiRequest } from "../services/api";
import { DEFAULT_AI_MODEL_ID } from "../services/models";
import { FILE_ICONS } from "../data/documents";

const FORMAT_OPTIONS = [
  {
    id: "executive",
    label: "Executive Overview",
    description: "High-level synthesis & core conclusions",
    icon: "subject",
  },
  {
    id: "bullets",
    label: "Key Takeaways",
    description: "Scannable bullet points & action items",
    icon: "format_list_bulleted",
  },
  {
    id: "detailed",
    label: "Section Breakdown",
    description: "In-depth chapter-by-chapter analysis",
    icon: "view_agenda",
  },
];

function formatSummaryTimestamp(value) {
  if (!value) return "—";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function extractSummary(record) {
  if (!record) return "";

  let content = record.content ?? {};

  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch {
      return content;
    }
  }

  return typeof content.summary === "string"
    ? content.summary
    : "";
}

export default function Summaries() {
  const showToast = useToast();
  const [searchParams] = useSearchParams();

  const {
    documents,
    documentsLoading,
    documentsError,
    fetchDocuments,
    preferences,
    aiModels,
    aiModelsLoading,
    aiModelsError,
    ollamaAvailable,
    ollamaError,
    refreshAiModels,
    userDefaultAiModel,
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

  const [format, setFormat] = useState(
    preferences.ai.defaultSummaryFormat ?? "executive",
  );

  const [selectedModel, setSelectedModel] = useState(
    DEFAULT_AI_MODEL_ID,
  );
  const modelInitializedRef = useRef(false);

  const [summaryRecord, setSummaryRecord] = useState(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const generationAbortRef = useRef(null);

  const activeDoc =
    indexedDocuments.find((doc) => doc.id === selectedDocId) ??
    indexedDocuments[0] ??
    null;

  const summaryText = extractSummary(summaryRecord);

  const summaryContent =
    summaryRecord?.content &&
    typeof summaryRecord.content === "object"
      ? summaryRecord.content
      : {};

  const activeModel = aiModels.find(
    (model) => model.id === selectedModel,
  );

  const summaryModelLabel = summaryContent.model
    ? aiModels.find((model) => model.id === summaryContent.model)
        ?.display_name ?? summaryContent.model
    : "—";

  const generatedAtLabel = formatSummaryTimestamp(
    summaryRecord?.updated_at ?? summaryRecord?.created_at,
  );

  const installedModels = aiModels.filter(
    (model) => model.installed,
  );

  const modelCheckFailed = Boolean(
    aiModelsError || ollamaAvailable === false,
  );

  // If the local availability check itself failed, let the user still
  // attempt generation instead of locking the button permanently. The
  // backend validates availability and returns a clear error if needed.
  const canGenerate =
    !aiModelsLoading &&
    (Boolean(activeModel?.installed) || modelCheckFailed);

  const wordCount = summaryText
    ? summaryText.trim().split(/\s+/).length
    : 0;

  const readingTime = Math.max(
    1,
    Math.ceil(wordCount / 200),
  );

  // Keep the selected document synchronized with the available documents.
  useEffect(() => {
    if (
      !selectedDocId ||
      !indexedDocuments.some((doc) => doc.id === selectedDocId)
    ) {
      setSelectedDocId(defaultDocId);
    }
  }, [selectedDocId, defaultDocId, indexedDocuments]);

  // Initialize the model using the user's saved preference, then keep
  // the user's manual selection unless that model becomes unavailable.
  useEffect(() => {
    const available = aiModels.filter((model) => model.installed);

    if (available.length === 0) return;

    const preferred = available.find(
      (model) => model.id === userDefaultAiModel,
    );

    if (!modelInitializedRef.current) {
      modelInitializedRef.current = true;
      setSelectedModel(
        preferred?.id ??
          available.find((model) => model.id === DEFAULT_AI_MODEL_ID)?.id ??
          available[0].id,
      );
      return;
    }

    setSelectedModel((current) => {
      if (available.some((model) => model.id === current)) {
        return current;
      }

      return preferred?.id ?? available[0].id;
    });
  }, [aiModels, userDefaultAiModel]);

  // Load an existing summary whenever document or format changes.
  useEffect(() => {
    if (!activeDoc) {
      setSummaryRecord(null);
      setLoadingSummary(false);
      return;
    }

    let cancelled = false;

    async function loadSummary() {
      try {
        setLoadingSummary(true);
        setSummaryRecord(null);

        const token = await getAuthToken();

        const result = await apiRequest(
          `/summaries?document_id=${encodeURIComponent(activeDoc.id)}`,
          { token },
        );

        const summaries = Array.isArray(result)
          ? result
          : result.summaries ?? [];

        const matchingSummary = summaries.find(
          (item) => item.format === format,
        );

        if (!cancelled) {
          setSummaryRecord(matchingSummary ?? null);
        }
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load summary:", error);
          showToast(error.message || "Unable to load summary.");
        }
      } finally {
        if (!cancelled) {
          setLoadingSummary(false);
        }
      }
    }

    loadSummary();

    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id, format, getAuthToken]);

  // Abort any in-flight summary generation when leaving the page.
  useEffect(() => {
    return () => {
      generationAbortRef.current?.abort();
    };
  }, []);

  // Generate or regenerate a summary.
  const handleGenerate = useCallback(async () => {
    if (!activeDoc || isGenerating) return;

    if (!canGenerate) {
      showToast("Please select an installed Ollama model.");
      return;
    }

    const controller = new AbortController();
    generationAbortRef.current = controller;

    try {
      setIsGenerating(true);

      const token = await getAuthToken();

      const result = await apiRequest("/summaries/generate", {
        method: "POST",
        token,
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          document_id: activeDoc.id,
          format,
          model_id: selectedModel,
        }),
      });

      if (controller.signal.aborted) return;

      const savedSummary = result.summary ?? result;

      setSummaryRecord(savedSummary);

      showToast(
        `${format} summary generated successfully.`,
      );
    } catch (error) {
      if (error.name === "AbortError" || controller.signal.aborted) {
        return;
      }

      console.error("Summary generation failed:", error);

      showToast(
        error.message || "Unable to generate summary.",
      );
    } finally {
      if (generationAbortRef.current === controller) {
        generationAbortRef.current = null;
        setIsGenerating(false);
      }
    }
  }, [
    activeDoc,
    isGenerating,
    canGenerate,
    getAuthToken,
    format,
    selectedModel,
    showToast,
  ]);

  const handleCancelGenerate = useCallback(() => {
    if (!generationAbortRef.current) return;

    generationAbortRef.current.abort();
    generationAbortRef.current = null;
    setIsGenerating(false);
    showToast("Summary generation cancelled.");
  }, [showToast]);

  function buildMarkdownText() {
    if (!activeDoc || !summaryText) return "";

    return `# Summary: ${activeDoc.name}\n\n${summaryText}\n`;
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

    const blob = new Blob([text], {
      type: "text/markdown;charset=utf-8",
    });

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
      <main className="scrollbar-subtle mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col gap-gutter-lg overflow-y-auto p-gutter-md sm:p-gutter-lg lg:gap-gutter-xl lg:p-page-margin">
        <header className="flex flex-col justify-between gap-gutter-md sm:flex-row sm:items-center">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              AI Document Summaries
            </h1>

            <p className="font-body text-body-md text-light-on-surface-variant">
              Distill indexed documents into executive briefs, takeaways, and detailed summaries.
            </p>
          </div>

          {activeDoc && summaryText && (
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined">
                  content_copy
                </span>
                Copy
              </button>

              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
              >
                <span className="material-symbols-outlined">
                  download
                </span>
                Export .md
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
        ) : documentsError && documents.length === 0 ? (
          <div
            role="alert"
            className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-light-error/40 bg-light-error-container/30 p-gutter-xl text-center"
          >
            <span
              className="material-symbols-outlined text-headline-lg text-light-error"
              aria-hidden="true"
            >
              cloud_off
            </span>

            <h2 className="font-headline text-headline-sm text-light-on-surface">
              Could not load your documents
            </h2>

            <p className="max-w-md font-body text-body-md text-light-on-surface-variant">
              {documentsError}
            </p>

            <button
              type="button"
              onClick={() => {
                void fetchDocuments().catch(() => {});
              }}
              className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary"
            >
              <span className="material-symbols-outlined text-title-md">
                refresh
              </span>
              Retry
            </button>
          </div>
        ) : !activeDoc ? (
          <div className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
            <span className="material-symbols-outlined text-headline-lg text-light-primary">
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
            <aside className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-lg shadow-sm lg:col-span-4">
              <div className="flex flex-col gap-gutter-xs">
                <label
                  htmlFor="summary-doc-select"
                  className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  Source Document
                </label>

                <Select
                  id="summary-doc-select"
                  value={activeDoc.id}
                  onChange={(event) =>
                    setSelectedDocId(event.target.value)
                  }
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

              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-md">
                <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Summary Format
                </span>

                <div className="flex flex-col gap-gutter-sm">
                  {FORMAT_OPTIONS.map((option) => {
                    const active = format === option.id;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => setFormat(option.id)}
                        className={`group flex items-start gap-gutter-sm rounded-md border p-gutter-sm text-left transition-all duration-state-change ${
                          active
                            ? "border-light-primary bg-light-primary/10 shadow-sm"
                            : "border-light-outline-variant bg-light-surface-container-low/50 hover:border-light-primary/50 hover:bg-light-surface-container-high/60"
                        }`}
                      >
                        <span
                          className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded transition-colors duration-state-change ${
                            active
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container-high text-light-on-surface-variant group-hover:text-light-on-surface"
                          }`}
                        >
                          <span className="material-symbols-outlined text-title-md">
                            {option.icon}
                          </span>
                        </span>

                        <div className="flex min-w-0 flex-col gap-0.5">
                          <span
                            className={`font-label text-label-md ${
                              active
                                ? "text-light-on-surface"
                                : "text-light-on-surface"
                            }`}
                          >
                            {option.label}
                          </span>
                          <span className="font-body text-body-sm text-light-on-surface-variant">
                            {option.description}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-md">
                <label
                  htmlFor="summary-model-select"
                  className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant"
                >
                  AI Model
                </label>

                <Select
                  id="summary-model-select"
                  value={selectedModel}
                  onChange={(event) =>
                    setSelectedModel(event.target.value)
                  }
                  wrapperClassName="w-full"
                  className="w-full"
                  disabled={aiModelsLoading || installedModels.length === 0}
                >
                  {aiModels.length === 0 && (
                    <option value={selectedModel}>
                      {aiModelsLoading
                        ? "Loading models..."
                        : "Models unavailable"}
                    </option>
                  )}

                  {aiModels.map((model) => (
                    <option
                      key={model.id}
                      value={model.id}
                      disabled={!model.installed}
                    >
                      {model.display_name}
                      {model.id === userDefaultAiModel
                        ? " · Default"
                        : ""}
                      {model.installed
                        ? ""
                        : " · Not installed"}
                    </option>
                  ))}
                </Select>

                {!aiModelsLoading && installedModels.length === 0 && (
                  <div className="mt-1 flex flex-col gap-2 rounded-md border border-light-error/40 bg-light-error-container/20 p-gutter-sm">
                    <p className="text-xs text-light-error">
                      {ollamaError ||
                        aiModelsError ||
                        "No installed Ollama models are available."}
                    </p>

                    <button
                      type="button"
                      onClick={() => {
                        void refreshAiModels().catch(() => {});
                      }}
                      className="inline-flex items-center justify-center gap-1 rounded border border-light-outline-variant bg-light-surface-container-low px-gutter-sm py-1 font-label text-label-sm text-light-on-surface hover:border-light-primary/60"
                    >
                      <span className="material-symbols-outlined text-sm">
                        refresh
                      </span>
                      Retry model check
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-gutter-sm border-t border-light-outline-variant pt-gutter-md">
                <span className="font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Summary Information
                </span>

                {summaryText ? (
                  <div className="grid grid-cols-2 gap-gutter-sm">
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Words
                      </p>
                      <p className="mt-0.5 font-title text-title-sm text-light-on-surface">
                        {wordCount}
                      </p>
                    </div>
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Reading time
                      </p>
                      <p className="mt-0.5 font-title text-title-sm text-light-on-surface">
                        {readingTime} min
                      </p>
                    </div>
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Chunks
                      </p>
                      <p className="mt-0.5 font-title text-title-sm text-light-on-surface">
                        {summaryContent.processed_chunks ?? "—"}
                      </p>
                    </div>
                    <div className="rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Model
                      </p>
                      <p className="mt-0.5 truncate font-title text-title-sm text-light-on-surface" title={summaryModelLabel}>
                        {summaryModelLabel}
                      </p>
                    </div>
                    <div className="col-span-2 rounded-md border border-light-outline-variant bg-light-surface-container-low p-gutter-sm">
                      <p className="font-label text-label-sm text-light-on-surface-variant">
                        Generated
                      </p>
                      <p className="mt-0.5 font-title text-title-sm text-light-on-surface">
                        {generatedAtLabel}
                      </p>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low/50 p-gutter-sm text-sm text-light-on-surface-variant">
                    Generate a summary to see word count, reading time, and model details.
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant pt-gutter-md">
                <Link
                  to={`/workspace/${activeDoc.id}`}
                  className="inline-flex items-center justify-between rounded-md border border-light-primary/30 bg-light-primary/10 px-gutter-md py-gutter-sm font-label text-label-md text-light-primary transition-colors hover:bg-light-primary/20"
                >
                  <span>Open in Workspace</span>
                  <span className="material-symbols-outlined text-title-md">
                    open_in_new
                  </span>
                </Link>

                <Link
                  to={`/chat?doc=${activeDoc.id}`}
                  className="inline-flex items-center justify-between rounded-md border border-light-outline-variant bg-light-surface-container-low px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface transition-colors hover:border-light-primary/50 hover:bg-light-surface-container-high"
                >
                  <span>Ask AI about this doc</span>
                  <span className="material-symbols-outlined text-title-md">
                    chat_spark
                  </span>
                </Link>
              </div>
            </aside>

            <article className="flex flex-col gap-gutter-lg rounded-md border border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl shadow-sm lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant/40 pb-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
                    <span className="material-symbols-outlined text-title-lg">
                      {FILE_ICONS[activeDoc.type] ?? "description"}
                    </span>
                  </span>

                  <div>
                    <h2 className="font-title text-title-md text-light-on-surface">
                      {activeDoc.name}
                    </h2>

                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {summaryText
                        ? `${readingTime} min read · ${summaryContent.processed_chunks ?? "—"} indexed chunks analyzed`
                        : "Document summary"}
                    </p>
                  </div>
                </div>

                {summaryText && (
                  <span className="rounded-full bg-success-container px-gutter-sm py-gutter-xs font-label text-label-md text-on-success-container">
                    Summary Generated
                  </span>
                )}
              </div>

              {loadingSummary ? (
                <div className="flex flex-col items-center gap-gutter-md py-gutter-xl">
                  <div className="h-8 w-8 animate-spin rounded-full border-4 border-light-outline-variant border-t-light-primary" />

                  <p className="text-sm text-light-on-surface-variant">
                    Loading saved summary...
                  </p>
                </div>
              ) : isGenerating ? (
                <div className="flex flex-col items-center gap-gutter-md py-gutter-xl text-center">
                  <div className="h-10 w-10 animate-spin rounded-full border-4 border-light-outline-variant border-t-light-primary" />

                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    Generating your summary
                  </h3>

                  <p className="max-w-md text-sm text-light-on-surface-variant">
                    IntelliDocs is analyzing your document using{" "}
                    {activeModel?.display_name ?? selectedModel}.
                    This may take a little while.
                  </p>

                  <button
                    type="button"
                    onClick={handleCancelGenerate}
                    className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-sm font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                  >
                    <span className="material-symbols-outlined">
                      close
                    </span>
                    Cancel Generation
                  </button>
                </div>
              ) : summaryText ? (
                <section className="flex flex-col gap-gutter-md">
                  <MarkdownMessage text={summaryText} />

                  <div className="mt-gutter-md border-t border-light-outline-variant/40 pt-gutter-md">
                    <button
                      type="button"
                      onClick={handleGenerate}
                      disabled={isGenerating || !canGenerate}
                      className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary hover:bg-light-primary-container disabled:opacity-60"
                    >
                      <span className="material-symbols-outlined">
                        auto_awesome
                      </span>
                      Regenerate Summary
                    </button>
                  </div>
                </section>
              ) : (
                <div className="flex flex-col items-center gap-gutter-md py-gutter-xl text-center">
                  <span className="material-symbols-outlined text-headline-lg text-light-primary">
                    summarize
                  </span>

                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    No summary generated yet
                  </h3>

                  <p className="max-w-md text-sm text-light-on-surface-variant">
                    Generate a {format} summary of this document using your selected AI model.
                  </p>

                  <button
                    type="button"
                    onClick={handleGenerate}
                    disabled={
                      isGenerating ||
                      aiModelsLoading ||
                      !canGenerate
                    }
                    className="inline-flex items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-lg text-light-on-primary hover:bg-light-primary-container disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined">
                      auto_awesome
                    </span>
                    Generate Summary
                  </button>
                </div>
              )}
            </article>
          </div>
        )}
      </main>
    </AppLayout>
  );
}