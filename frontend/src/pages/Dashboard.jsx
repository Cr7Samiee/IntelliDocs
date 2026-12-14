import { useRef, useState ,useEffect } from "react";
import { Link, useNavigate } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import StatusBadge from "../components/StatusBadge";
import { apiRequest } from "../services/api";
import { useToast } from "../components/useToast";
import {
  DASHBOARD_DOCUMENT_IDS,
  FILE_ICONS,
  getDocument,
  getStatusVariant,
  formatStatus,
} from "../data/documents";

const statCard =
  "flex h-full flex-col justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm";
const statIcon =
  "inline-flex h-9 w-9 items-center justify-center rounded bg-light-surface-container-low text-light-primary";

export default function Dashboard() {
  
  const navigate = useNavigate();
  const showToast = useToast();
  const uploadInputRef = useRef(null);
  const [search, setSearch] = useState("");
  const [showEmptyState, setShowEmptyState] = useState(false);
//1/ Backend Connection Status
const [backendStatus, setBackendStatus] = useState("Checking...");
//2. Check backend when Dashboard Loads
 useEffect(() => {
    async function checkBackend() {
      try {
        const data = await apiRequest("/health");

        if (data.status === "healthy") {
          setBackendStatus("Connected");
        } else {
          setBackendStatus("Unhealthy");
        }
      } catch (error) {
        setBackendStatus("Disconnected");
      }
    }

    checkBackend();
  }, []);
  const recentDocuments = DASHBOARD_DOCUMENT_IDS.map(getDocument).filter(Boolean);
  const query = search.trim().toLowerCase();
  const visibleDocuments = recentDocuments.filter((document) => {
    if (!query) return true;
    return [document.name, document.type, formatStatus(document.status), document.date]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  function openUploadPicker() {
    uploadInputRef.current?.click();
  }

  function handleFileSelected(event) {
    const file = event.target.files?.[0];
    if (file) {
      showToast(`Selected ${file.name}. Upload will start when the backend is connected.`);
    }
    event.target.value = "";
  }

  const quickActions = [
    {
      id: "upload",
      label: "Upload PDF",
      description: "Index a new document",
      icon: "picture_as_pdf",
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
        showToast("Choose a document to summarize from My Documents.");
        break;
      case "mcq":
        showToast("MCQ Generator will open once the RAG backend is connected.");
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
        accept=".pdf,.docx,.txt,.md"
        className="hidden"
        onChange={handleFileSelected}
      />

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-gutter-xl p-gutter-lg lg:p-page-margin">
        <section
          aria-labelledby="welcome-heading"
          className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-gutter-xs">
            <h1
              id="welcome-heading"
              className="text-balance font-headline text-headline-lg text-light-on-surface"
            >
              Welcome back!
            </h1>
            <p className="text-pretty font-body text-body-md text-light-on-surface-variant">
              Your intelligent workspace for documents and knowledge.
            </p>
            <p className="text-sm font-medium">
  Backend Status: {backendStatus}
</p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={openUploadPicker}
              className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change ease-state-change hover:bg-light-primary-container focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus-visible:ring-offset-2"
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                upload_file
              </span>
              <span className="font-label text-label-lg">Upload Document</span>
            </button>
          </div>
        </section>

        <section
          aria-label="Workspace statistics"
          className="grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-3"
        >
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
                142
              </p>
              <span className="font-label text-label-md text-success">+8 this week</span>
            </div>
          </article>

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
                1,847
              </p>
              <span className="font-label text-label-md text-success">+14% vs last mo</span>
            </div>
          </article>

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
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-baseline justify-between gap-gutter-sm">
                <p className="font-headline text-headline-lg tabular-nums text-light-on-surface">
                  1.8 GB
                </p>
                <span className="font-body text-body-sm tabular-nums text-light-on-surface-variant">
                  of 5.0 GB (36%)
                </span>
              </div>
              <div
                className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface-container"
                role="progressbar"
                aria-valuenow={36}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Storage used: 36%"
              >
                <div className="h-full w-[36%] rounded-full bg-light-primary" />
              </div>
            </div>
          </article>
        </section>

        <div className="grid grid-cols-1 items-start gap-gutter-lg lg:grid-cols-12">
          <section
            aria-labelledby="recent-docs-heading"
            className="flex flex-col gap-gutter-md lg:col-span-8"
          >
            <div className="flex items-center justify-between gap-gutter-md">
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
                  <span className="font-label text-label-md">View All</span>
                </Link>
              </div>
            </div>

            {showEmptyState ? (
              <div className="flex w-full flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
                  <span
                    className="material-symbols-outlined text-headline-md"
                    aria-hidden="true"
                  >
                    cloud_upload
                  </span>
                </span>
                <div className="flex max-w-sm flex-col gap-gutter-xs">
                  <h3 className="font-headline text-headline-sm text-light-on-surface">
                    No documents uploaded yet
                  </h3>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Upload your first PDF, lecture note, or research paper to ask AI questions with
                    source citations.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openUploadPicker}
                  className="inline-flex items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container"
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    upload_file
                  </span>
                  <span className="font-label text-label-lg">Upload Your First Document</span>
                </button>
              </div>
            ) : (
              <div className="w-full overflow-x-auto rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="border-b border-light-outline-variant/60 bg-light-surface-container-low/60">
                      <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant">
                        <span className="font-label text-label-md">Document Name</span>
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-gutter-md py-gutter-sm text-light-on-surface-variant"
                      >
                        <span className="font-label text-label-md">Upload Date</span>
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-gutter-md py-gutter-sm text-light-on-surface-variant"
                      >
                        <span className="font-label text-label-md">File Type</span>
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-gutter-md py-gutter-sm text-light-on-surface-variant"
                      >
                        <span className="font-label text-label-md">Status</span>
                      </th>
                      <th
                        scope="col"
                        className="whitespace-nowrap px-gutter-md py-gutter-sm text-right text-light-on-surface-variant"
                      >
                        <span className="font-label text-label-md">Actions</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-light-outline-variant/40">
                    {visibleDocuments.map((document) => (
                      <tr
                        key={document.id}
                        className="transition-colors duration-state-change hover:bg-light-surface-container-low/40"
                      >
                        <td className="px-gutter-md py-gutter-md text-light-on-surface">
                          <Link
                            to={`/workspace/${document.id}`}
                            className="flex items-center gap-gutter-sm transition-colors duration-state-change hover:text-light-primary"
                          >
                            <span
                              className="material-symbols-outlined shrink-0 text-title-lg text-light-primary"
                              aria-hidden="true"
                            >
                              {FILE_ICONS[document.type]}
                            </span>
                            <span className="font-title text-title-sm">{document.name}</span>
                          </Link>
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
                          <StatusBadge
                            variant={getStatusVariant(document.status)}
                            label={formatStatus(document.status)}
                          />
                        </td>
                        <td className="whitespace-nowrap px-gutter-md py-gutter-md text-right">
                          <button
                            type="button"
                            onClick={() =>
                              showToast("Actions: Open in Workspace, Summarize, Delete")
                            }
                            aria-label={`Document actions for ${document.name}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low hover:text-light-on-surface"
                          >
                            <span
                              className="material-symbols-outlined text-title-lg"
                              aria-hidden="true"
                            >
                              more_horiz
                            </span>
                          </button>
                        </td>
                      </tr>
                    ))}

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
                  className="flex w-full items-center justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md text-left shadow-sm transition-colors duration-state-change ease-state-change hover:border-light-primary hover:bg-light-surface-container-low/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
                >
                  <div className="flex min-w-0 items-center gap-gutter-md">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
                      <span
                        className="material-symbols-outlined text-title-lg"
                        aria-hidden="true"
                      >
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
                  <span
                    className="material-symbols-outlined shrink-0 text-title-md text-light-on-surface-variant"
                    aria-hidden="true"
                  >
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
