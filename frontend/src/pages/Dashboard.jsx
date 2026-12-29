
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth, useUser } from "@clerk/react";
import AppLayout from "../components/AppLayout";
import StatusBadge from "../components/StatusBadge";
import UploadProgressModal from "../components/UploadProgressModal";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import {
  FILE_ICONS,
  formatDocumentDate,
  formatStatus,
  getStatusVariant,
} from "../data/documents";
import { apiRequest, withTokenRefresh } from "../services/api";
import { formatBytes } from "../utils/formatBytes";

const statCard =
  "flex h-full flex-col justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm";

const statIcon =
  "inline-flex h-9 w-9 items-center justify-center rounded bg-light-surface-container-low text-light-primary";

// Display reference only. This is not an enforced storage limit (5 GB decimal).
const STORAGE_QUOTA_BYTES = 5_000_000_000;

const DOCUMENT_STATUS_MAP = {
  processed: "Completed",
  processing: "Processing",
  uploading: "Uploading",
  failed: "Failed",
};

export default function Dashboard() {
  const navigate = useNavigate();
  const showToast = useToast();

  const {
    documents,
    documentsLoading,
    pendingUploadDocuments,
    uploadDocuments,
    dismissUploadTask,
    deleteDocument,
    getAuthToken,
  } = useWorkspace();

  // Clerk user information
  const { isLoaded, user } = useUser();
  const { isSignedIn, isLoaded: clerkLoaded } = useAuth();
  const clerkUserId = user?.id ?? null;

  const userName =
    user?.firstName ||
    user?.fullName ||
    user?.username ||
    "there";

  const userEmail =
    user?.primaryEmailAddress?.emailAddress || "";

  const uploadInputRef = useRef(null);
  const uploadAbortRef = useRef(null);
  const menuContainerRef = useRef(null);

  const [search, setSearch] = useState("");
  const [showEmptyState, setShowEmptyState] = useState(false);
  const [openMenuDocId, setOpenMenuDocId] = useState(null);
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(true);
  const [statsError, setStatsError] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [deletingDocId, setDeletingDocId] = useState(null);
  const statsRequestRef = useRef(0);

  // Fetch dashboard statistics from the authenticated backend.
  const fetchStats = useCallback(async ({ silent = false } = {}) => {
    if (!isSignedIn || !clerkLoaded || !clerkUserId) {
      setStatsLoading(false);
      return;
    }

    const requestId = ++statsRequestRef.current;

    try {
      if (!silent) {
        setStatsLoading(true);
        setStatsError(null);
      }

      const data = await withTokenRefresh(getAuthToken, (token) =>
        apiRequest("/dashboard/stats", { token }),
      );

      if (requestId !== statsRequestRef.current) return;

      setStats(data);
    } catch (error) {
      if (requestId !== statsRequestRef.current) return;

      console.error("Failed to fetch dashboard stats:", error);
      if (!silent) {
        setStatsError(error.message || "Unable to load workspace statistics.");
      }
    } finally {
      if (!silent && requestId === statsRequestRef.current) {
        setStatsLoading(false);
      }
    }
  }, [isSignedIn, clerkLoaded, clerkUserId, getAuthToken]);

  // Reset account-scoped stats whenever the signed-in Clerk user changes.
  useEffect(() => {
    setStats(null);
    setStatsError(null);
    setStatsLoading(true);
  }, [clerkUserId]);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  // Calculate storage usage.
  const storageBytes = stats?.storage_used;
  const unmeasuredDocuments = stats?.storage_unmeasured_documents ?? 0;
  const storageIncomplete = stats != null && unmeasuredDocuments > 0;

  const storageUsedPercent =
    storageBytes == null
      ? 0
      : Math.min(
          (Math.max(0, storageBytes) / STORAGE_QUOTA_BYTES) * 100,
          100,
        );

  // Close document menu when clicking outside.
  useEffect(() => {
    if (!openMenuDocId) return undefined;

    function handleOutsideClick(event) {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(event.target)
      ) {
        setOpenMenuDocId(null);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setOpenMenuDocId(null);
      }
    }

    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openMenuDocId]);

  const recentDocuments = [
    ...pendingUploadDocuments.map((document) => ({
      ...document,
      stage: document.uploadStage,
      error: document.uploadError,
    })),
    ...(stats?.recent_documents || []).map((doc) => ({
      id: doc.id,
      name: doc.filename,
      type: doc.file_type,
      date: formatDocumentDate(doc.created_at),
      status: DOCUMENT_STATUS_MAP[doc.status] ?? doc.status ?? "Completed",
      size: formatBytes(doc.size_bytes),
      isLocalUpload: false,
      error: null,
    })),
  ];

  const query = search.trim().toLowerCase();

  const visibleDocuments = recentDocuments.filter((document) => {
    if (!query) return true;

    return [
      document.name,
      document.type,
      formatStatus(document.status),
      document.date,
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  const hasProcessingDocuments = recentDocuments.some(
    (document) =>
      !document.isLocalUpload && document.status === "Processing",
  );

  useEffect(() => {
    if (!hasProcessingDocuments) return undefined;

    let cancelled = false;
    let timerId = null;
    let attempts = 0;

    async function pollStats() {
      await fetchStats({ silent: true }).catch(() => {});
      attempts += 1;

      if (!cancelled && attempts < 240) {
        timerId = window.setTimeout(pollStats, 2500);
      }
    }

    timerId = window.setTimeout(pollStats, 1500);

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [hasProcessingDocuments, fetchStats]);

  function openUploadPicker() {
    if (uploading) return;
    uploadInputRef.current?.click();
  }

  function cancelUpload() {
    uploadAbortRef.current?.abort();
  }

  async function handleFileSelected(event) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (files.length === 0 || uploading) return;

    const label =
      files.length === 1 ? files[0].name : `${files.length} documents`;

    const controller = new AbortController();
    uploadAbortRef.current = controller;

    try {
      setUploading(true);
      showToast(`Uploading ${label}...`);

      await uploadDocuments(files, { signal: controller.signal });
      await fetchStats();

      showToast(`Uploaded ${label}. Indexing in progress...`);
    } catch (error) {
      if (error.name === "AbortError") {
        showToast("Upload cancelled.");
        await fetchStats();
      } else {
        console.error("Upload failed:", error);
        showToast(error.message || "Upload failed.");
        await fetchStats().catch(() => {});
      }
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }

      setUploading(false);
    }
  }

  const quickActions = [
    {
      id: "upload",
      label: "Upload Document",
      description: "Index a new document",
      icon: "upload_file",
    },
    {
      id: "chat",
      label: "Ask AI",
      description: "Query your knowledge base",
      icon: "chat_spark",
    },
    {
      id: "summary",
      label: "Generate Summary",
      description: "Extract key takeaways",
      icon: "auto_awesome",
    },
    {
      id: "mcq",
      label: "Create MCQs",
      description: "Build practice quizzes",
      icon: "fact_check",
    },
    {
      id: "flashcards",
      label: "Generate Flashcards",
      description: "Turn documents into study cards",
      icon: "style",
    },
  ];

  function runQuickAction(actionId) {
    switch (actionId) {
      case "upload":
        openUploadPicker();
        break;
      case "chat":
        navigate("/chat");
        break;
      case "summary":
        navigate("/summaries");
        break;
      case "mcq":
        navigate("/mcqs");
        break;
      case "flashcards":
        navigate("/flashcards");
        break;
      default:
        break;
    }
  }

  return (
    <AppLayout
      title="Dashboard"
      searchPlaceholder="Search documents, summaries, or chats..."
      searchValue={search}
      onSearchChange={setSearch}
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept=".pdf,.docx,.pptx,.txt,.md"
        multiple
        className="hidden"
        onChange={handleFileSelected}
      />

      <UploadProgressModal
        isOpen={uploading}
        tasks={pendingUploadDocuments}
        onCancel={cancelUpload}
      />

      <main className="scrollbar-subtle mx-auto flex min-h-0 w-full max-w-[1200px] flex-1 flex-col gap-gutter-lg overflow-y-auto p-gutter-md sm:p-gutter-lg lg:gap-gutter-xl lg:p-page-margin">
        <section
          aria-labelledby="welcome-heading"
          className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-gutter-xs">
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <h1
                id="welcome-heading"
                className="text-balance font-headline text-headline-lg text-light-on-surface"
              >
                Welcome back, {isLoaded ? userName : "there"}!
              </h1>
            </div>

            <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
              Your intelligent workspace for documents and knowledge.
            </p>

            {isLoaded && userEmail && (
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Signed in as: {userEmail}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-gutter-sm">
            <button
              type="button"
              onClick={openUploadPicker}
              disabled={uploading}
              className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-70"
            >
              {uploading ? (
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-light-on-primary/30 border-t-light-on-primary"
                  aria-hidden="true"
                />
              ) : (
                <span
                  className="material-symbols-outlined text-title-lg"
                  aria-hidden="true"
                >
                  upload_file
                </span>
              )}

              <span className="font-label text-label-lg">
                {uploading ? "Uploading..." : "Upload Document"}
              </span>
            </button>

            {uploading && (
              <button
                type="button"
                onClick={cancelUpload}
                aria-label="Cancel upload"
                className="inline-flex items-center justify-center gap-gutter-xs rounded border border-light-error/50 bg-light-error-container/40 px-gutter-md py-gutter-sm text-light-error transition-colors duration-state-change hover:bg-light-error-container"
              >
                <span
                  className="material-symbols-outlined text-title-lg"
                  aria-hidden="true"
                >
                  close
                </span>
                <span className="font-label text-label-md">Cancel</span>
              </button>
            )}
          </div>
        </section>

        <section
          aria-label="Workspace statistics"
          className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-3"
        >
          {/* TOTAL DOCUMENTS */}
          <article className={statCard}>
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-sm text-light-on-surface-variant">
                Total Documents
              </h2>

              <span className={statIcon}>
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  description
                </span>
              </span>
            </header>

            <div className="flex items-baseline justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">
                {(stats?.total_documents ?? documents.length) +
                  pendingUploadDocuments.length}
              </p>

              <span className="font-label text-label-md text-success">
                {recentDocuments.filter((d) => d.status === "Completed").length} indexed
              </span>
            </div>
          </article>

          {/* TOTAL QUERIES */}
          <article className={statCard}>
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-sm text-light-on-surface-variant">
                Total Queries
              </h2>

              <span className={statIcon}>
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  forum
                </span>
              </span>
            </header>

            <div className="flex items-baseline justify-between gap-gutter-sm">
              <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">
                {stats?.total_queries ?? 0}
              </p>

              <span className="font-label text-label-md text-light-on-surface-variant">
                {stats?.total_queries ? "queries this session" : "No queries yet"}
              </span>
            </div>
          </article>

          {/* STORAGE USED */}
          <article className={statCard}>
            <header className="flex items-center justify-between gap-gutter-sm">
              <h2 className="font-title text-title-sm text-light-on-surface-variant">
                Storage Used
              </h2>

              <span className={statIcon}>
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  cloud_done
                </span>
              </span>
            </header>

            {statsLoading ? (
              <div
                role="status"
                aria-live="polite"
                className="flex flex-col gap-gutter-md animate-pulse"
              >
                <div className="h-8 w-28 rounded bg-light-surface-container" />
                <div className="h-1.5 w-full rounded-full bg-light-surface-container" />
                <div className="h-3 w-36 rounded bg-light-surface-container" />
                <span className="sr-only">Loading storage usage...</span>
              </div>
            ) : statsError && stats == null ? (
              <div
                role="alert"
                className="flex flex-col gap-gutter-sm"
              >
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <p className="font-headline text-headline-lg text-light-on-surface">
                    Unavailable
                  </p>
                  <button
                    type="button"
                    onClick={() => void fetchStats()}
                    className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
                  >
                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      refresh
                    </span>
                    Retry
                  </button>
                </div>
                <p className="font-body text-body-xs text-light-error">
                  {statsError}
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-baseline justify-between gap-gutter-sm">
                  <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">
                    {formatBytes(storageBytes)}
                  </p>

                  <span className="text-right font-label text-label-md text-light-on-surface-variant">
                    {storageBytes == null
                      ? "Unavailable"
                      : storageIncomplete
                        ? "Partial total"
                        : "Used this workspace"}
                  </span>
                </div>

                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface-container"
                  role="progressbar"
                  aria-valuenow={storageUsedPercent}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`Storage used: ${storageUsedPercent.toFixed(2)}%`}
                >
                  <div
                    className="h-full rounded-full bg-light-primary transition-all duration-700 ease-out"
                    style={{ width: `${storageUsedPercent}%` }}
                  />
                </div>

                <p className="font-body text-body-xs text-light-on-surface-variant">
                  {storageBytes == null
                    ? storageIncomplete
                      ? `${unmeasuredDocuments} document ${unmeasuredDocuments === 1 ? "size" : "sizes"} could not be determined.`
                      : "Storage information unavailable"
                    : `${storageUsedPercent.toFixed(2)}% of 5 GB reference allocation`}
                </p>
              </div>
            )}
          </article>
        </section>

        <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
          <section
            aria-labelledby="recent-docs-heading"
            className="flex flex-col gap-gutter-md lg:col-span-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm sm:gap-gutter-md">
              <h2
                id="recent-docs-heading"
                className="font-headline text-headline-sm text-light-on-surface"
              >
                Recent Documents
              </h2>

              <div className="flex items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setShowEmptyState((current) => !current)}
                  className="inline-flex items-center justify-center gap-gutter-xs rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-sm py-gutter-xs text-light-on-surface-variant transition-colors duration-state-change hover:text-light-on-surface"
                >
                  <span className="font-label text-label-md">
                    {showEmptyState ? "Show Documents" : "Preview Empty State"}
                  </span>
                </button>

                <Link
                  to="/documents"
                  className="inline-flex items-center justify-center gap-gutter-sm rounded border border-light-outline-variant bg-light-surface-container-lowest px-gutter-md py-gutter-xs text-light-on-surface transition-colors duration-state-change ease-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                >
                  <span className="font-label text-label-md">
                    View All
                  </span>
                </Link>
              </div>
            </div>

            {(documentsLoading || statsLoading) &&
            documents.length === 0 &&
            pendingUploadDocuments.length === 0 ? (
              <div
                role="status"
                aria-live="polite"
                className="flex w-full flex-col items-center justify-center gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xl text-center"
              >
                <span
                  className="h-8 w-8 animate-spin rounded-full border-4 border-light-surface-container border-t-light-primary"
                  aria-hidden="true"
                />
                <p className="font-body text-body-md text-light-on-surface-variant">
                  Loading your documents...
                </p>
              </div>
            ) : showEmptyState ||
              (documents.length === 0 &&
                pendingUploadDocuments.length === 0) ? (
              <div className="flex w-full flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
                  <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                    cloud_upload
                  </span>
                </span>

                <div className="flex max-w-sm flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    No documents uploaded yet
                  </h3>

                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Upload your first PDF, PowerPoint, lecture note, or research paper to ask AI questions with
                    source citations.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={openUploadPicker}
                  disabled={uploading}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {uploading ? (
                    <span
                      className="h-4 w-4 animate-spin rounded-full border-2 border-light-on-primary/30 border-t-light-on-primary"
                      aria-hidden="true"
                    />
                  ) : (
                    <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                      upload_file
                    </span>
                  )}

                  <span className="font-label text-label-lg">
                    {uploading ? "Uploading..." : "Upload Your First Document"}
                  </span>
                </button>
              </div>
            ) : (
              <div
                ref={menuContainerRef}
                className="w-full overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm"
              >
                <table className="w-full min-w-[720px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-light-outline-variant/60 bg-light-surface-container-low/60">
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant">
                        <span className="font-label text-label-md">Document Name</span>
                      </th>

                      <th scope="col" className="whitespace-nowrap px-gutter-md py-gutter-sm text-light-on-surface-variant">
                        <span className="font-label text-label-md">Upload Date</span>
                      </th>

                      <th scope="col" className="whitespace-nowrap px-gutter-md py-gutter-sm text-light-on-surface-variant">
                        <span className="font-label text-label-md">File Type</span>
                      </th>

                      <th scope="col" className="whitespace-nowrap px-gutter-md py-gutter-sm text-light-on-surface-variant">
                        <span className="font-label text-label-md">Status</span>
                      </th>

                      <th scope="col" className="whitespace-nowrap px-gutter-md py-gutter-sm text-right text-light-on-surface-variant">
                        <span className="font-label text-label-md">Actions</span>
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-light-outline-variant/40">
                    {visibleDocuments.map((document) => {
                      const isMenuOpen = openMenuDocId === document.id;
                      const isDeleting = deletingDocId === document.id;
                      const isLocalUpload = Boolean(document.isLocalUpload);

                      return (
                        <tr
                          key={document.id}
                          aria-busy={isDeleting}
                          className={`transition-colors duration-state-change hover:bg-light-surface-container-low/40 ${
                            isDeleting ? "opacity-60" : ""
                          }`}
                        >
                          <td className="px-gutter-md py-gutter-md text-light-on-surface">
                            <div className="flex flex-col gap-gutter-xs">
                              {isLocalUpload ? (
                                <span className="flex items-center gap-gutter-sm">
                                  <span className="material-symbols-outlined shrink-0 text-title-lg text-light-primary" aria-hidden="true">
                                    {FILE_ICONS[document.type] ?? "description"}
                                  </span>
                                  <span className="font-title text-title-sm">
                                    {document.name}
                                  </span>
                                </span>
                              ) : (
                                <Link
                                  to={`/workspace/${document.id}`}
                                  className="flex items-center gap-gutter-sm transition-colors duration-state-change hover:text-light-primary"
                                >
                                  <span className="material-symbols-outlined shrink-0 text-title-lg text-light-primary" aria-hidden="true">
                                    {FILE_ICONS[document.type] ?? "description"}
                                  </span>

                                  <span className="font-title text-title-sm">
                                    {document.name}
                                  </span>
                                </Link>
                              )}
                              {isLocalUpload && document.error && (
                                <span className="font-body text-body-xs text-light-error">
                                  {document.error}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-gutter-md py-gutter-md tabular-nums text-light-on-surface-variant">
                            <span className="font-body text-body-md">{document.date}</span>
                          </td>

                          <td className="whitespace-nowrap px-gutter-md py-gutter-md">
                            <span className="rounded-sm bg-light-surface-container px-gutter-sm py-gutter-xs font-mono text-mono-sm text-light-on-surface-variant">
                              {document.type}
                            </span>
                          </td>

                          <td className="whitespace-nowrap px-gutter-md py-gutter-md">
                            {isDeleting ? (
                              <span
                                role="status"
                                aria-live="polite"
                                className="inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface-variant"
                              >
                                <span
                                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-light-primary/30 border-t-light-primary"
                                  aria-hidden="true"
                                />
                                Deleting...
                              </span>
                            ) : isLocalUpload &&
                              document.status === "Uploading" ? (
                              <span
                                role="status"
                                aria-live="polite"
                                className="inline-flex items-center gap-gutter-xs rounded-full bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface-variant"
                              >
                                <span
                                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-light-primary/30 border-t-light-primary"
                                  aria-hidden="true"
                                />
                                {document.stage === "queued"
                                  ? "Queued..."
                                  : "Uploading..."}
                              </span>
                            ) : document.status === "Processing" ? (
                              <span
                                role="status"
                                aria-live="polite"
                                className="inline-flex items-center gap-gutter-xs rounded-full bg-warning-container px-gutter-sm py-gutter-xs font-label text-label-md text-on-warning-container"
                              >
                                <span
                                  className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-warning/30 border-t-warning"
                                  aria-hidden="true"
                                />
                                Chunking...
                              </span>
                            ) : (
                              <StatusBadge
                                variant={getStatusVariant(document.status)}
                                label={formatStatus(document.status)}
                              />
                            )}
                          </td>

                          <td className="relative whitespace-nowrap px-gutter-md py-gutter-md text-right">
                            {isLocalUpload ? (
                              document.status === "Failed" ? (
                                <button
                                  type="button"
                                  onClick={() => dismissUploadTask(document.id)}
                                  className="inline-flex items-center rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container"
                                >
                                  Dismiss
                                </button>
                              ) : (
                                <span
                                  className="font-body text-body-sm text-light-on-surface-variant"
                                  aria-label="Upload in progress"
                                >
                                  —
                                </span>
                              )
                            ) : (
                            <>
                            <button
                              type="button"
                              aria-expanded={isMenuOpen}
                              aria-haspopup="menu"
                              disabled={isDeleting}
                              onClick={() =>
                                setOpenMenuDocId((prev) =>
                                  prev === document.id ? null : document.id
                                )
                              }
                              aria-label={`Document actions for ${document.name}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                                more_horiz
                              </span>
                            </button>

                            {isMenuOpen && (
                              <div
                                role="menu"
                                className="absolute right-gutter-md top-12 z-20 flex w-48 flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xs text-left shadow-lg"
                              >
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuDocId(null);
                                    navigate(`/workspace/${document.id}`);
                                  }}
                                  className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    open_in_new
                                  </span>
                                  Open in Workspace
                                </button>

                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuDocId(null);
                                    navigate(`/summaries?doc=${document.id}`);
                                  }}
                                  className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    summarize
                                  </span>
                                  Summarize
                                </button>

                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuDocId(null);
                                    navigate(`/mcqs?doc=${document.id}`);
                                  }}
                                  className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    quiz
                                  </span>
                                  Generate MCQs
                                </button>

                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => {
                                    setOpenMenuDocId(null);
                                    navigate(`/flashcards?doc=${document.id}`);
                                  }}
                                  className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    style
                                  </span>
                                  Generate Flashcards
                                </button>

                                <button
                                  type="button"
                                  role="menuitem"
                                  disabled={isDeleting}
                                  onClick={async () => {
                                    setOpenMenuDocId(null);

                                    if (
                                      !window.confirm(
                                        `Delete "${document.name}" permanently?`
                                      )
                                    ) {
                                      return;
                                    }

                                    try {
                                      setDeletingDocId(document.id);
                                      showToast(`Deleting ${document.name}...`);

                                      await deleteDocument(document.id);
                                      await fetchStats();

                                      showToast(`Deleted ${document.name}.`);
                                    } catch (error) {
                                      showToast(
                                        error.message || "Document deletion failed."
                                      );
                                    } finally {
                                      setDeletingDocId(null);
                                    }
                                  }}
                                  className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs font-label text-label-md text-light-error hover:bg-light-error-container/40 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                                    delete
                                  </span>
                                  Delete
                                </button>
                              </div>
                            )}
                            </>
                            )}
                          </td>
                        </tr>
                      );
                    })}

                    {visibleDocuments.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="px-gutter-md py-gutter-xl text-center font-body text-body-md text-light-on-surface-variant"
                        >
                          No documents match “{search}”.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section
            aria-labelledby="quick-actions-heading"
            className="flex flex-col gap-gutter-md lg:col-span-4"
          >
            <div className="flex h-8 items-center justify-between">
              <h2
                id="quick-actions-heading"
                className="font-headline text-headline-sm text-light-on-surface"
              >
                Quick Actions
              </h2>
            </div>

            <div className="grid grid-cols-1 gap-gutter-md sm:grid-cols-2 lg:grid-cols-1">
              {quickActions.map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => runQuickAction(action.id)}
                  disabled={action.id === "upload" && uploading}
                  className="flex w-full items-center justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md text-left shadow-sm transition-colors duration-state-change ease-state-change hover:border-light-primary hover:bg-light-surface-container-low/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <div className="flex min-w-0 items-center gap-gutter-md">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
                      <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                        {action.icon}
                      </span>
                    </span>

                    <div className="min-w-0">
                      <h3 className="font-title text-title-sm text-light-on-surface">
                        {action.label}
                      </h3>

                      <p className="font-body text-body-sm text-light-on-surface-variant">
                        {action.description}
                      </p>
                    </div>
                  </div>

                  <span className="material-symbols-outlined shrink-0 text-title-md text-light-on-surface-variant" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              ))}
            </div>
          </section>
        </div>
      </main>
    </AppLayout>
  );
}
