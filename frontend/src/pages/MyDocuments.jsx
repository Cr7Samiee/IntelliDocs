import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import Select from "../components/Select";
import StatusBadge from "../components/StatusBadge";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";
import { FILE_ICONS } from "../data/documents";

export default function MyDocuments() {
  const navigate = useNavigate();
  const showToast = useToast();
  const {
    documents,
    preferences,
    uploadDocuments,
    renameDocument,
    deleteDocument,
    retryDocument,
    reindexDocument,
  } = useWorkspace();
const [actionLoading, setActionLoading] = useState(false);
  const uploadInputRef = useRef(null);
  const menuContainerRef = useRef(null);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [view, setView] = useState(preferences.defaultDocView ?? "grid");
  const [isDragging, setIsDragging] = useState(false);
  const [openMenuDocId, setOpenMenuDocId] = useState(null);
  const [renamingDocId, setRenamingDocId] = useState(null);
  const [renameValue, setRenameValue] = useState("");

  useEffect(() => {
    if (!openMenuDocId) return undefined;
    function handleOutsideClick(event) {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        setOpenMenuDocId(null);
      }
    }
    function handleEscape(event) {
      if (event.key === "Escape") setOpenMenuDocId(null);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openMenuDocId]);

  const query = search.trim().toLowerCase();
  const visibleDocuments = documents.filter((document) => {
    const matchesQuery =
      !query || `${document.name} ${document.type} ${document.status}`.toLowerCase().includes(query);
    const matchesType = typeFilter === "all" || document.type === typeFilter;
    const matchesStatus = statusFilter === "all" || document.status === statusFilter;
    return matchesQuery && matchesType && matchesStatus;
  });

  async function handleFiles(fileList) {
  const files = Array.from(fileList ?? []);

  if (files.length === 0) return;

  try {
    setActionLoading(true);

    showToast(
      `Uploading ${files.length === 1 ? files[0].name : `${files.length} documents`}...`,
    );

    await uploadDocuments(files);

    showToast("Documents uploaded and processed successfully.");
  } catch (error) {
    console.error("Upload failed:", error);
    showToast(error.message || "Document upload failed.");
  } finally {
    setActionLoading(false);
  }
}

  function handleFileSelected(event) {
    handleFiles(event.target.files);
    event.target.value = "";
  }

  function handleDrop(event) {
    event.preventDefault();
    setIsDragging(false);
    handleFiles(event.dataTransfer.files);
  }

  async function submitRename(event, docId) {
  event.preventDefault();

  if (!renameValue.trim()) return;

  try {
    setActionLoading(true);

    await renameDocument(docId, renameValue);

    setRenamingDocId(null);
    setRenameValue("");

    showToast("Document renamed successfully.");
  } catch (error) {
    showToast(error.message || "Rename failed.");
  } finally {
    setActionLoading(false);
  }
}

  const gridClass =
    view === "grid"
      ? "grid grid-cols-1 items-stretch gap-gutter-lg md:grid-cols-2 xl:grid-cols-3"
      : "grid grid-cols-1 items-stretch gap-gutter-md";

  return (
    <AppLayout
      title="My Documents"
      searchPlaceholder="Search documents by title or tag..."
      searchValue={search}
      onSearchChange={setSearch}
    >
      <input
        ref={uploadInputRef}
        type="file"
        accept=".pdf,.docx,.txt,.md"
        multiple
        className="hidden"
        onChange={handleFileSelected}
      />

      <main className="mx-auto flex w-full max-w-[1200px] flex-1 flex-col gap-gutter-lg p-gutter-lg lg:p-page-margin">
        <section className="flex flex-col gap-gutter-md sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-col gap-gutter-xs">
            <h1 className="font-headline text-headline-lg text-light-on-surface">
              Document Library
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant">
              Upload, organize, and monitor vector indexing across your knowledge base.
            </p>
          </div>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex shrink-0 items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              upload_file
            </span>
            <span className="font-label text-label-lg">Upload Document</span>
          </button>
        </section>

        <section
          aria-label="Upload dropzone"
          onDragOver={(event) => {
            event.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-between gap-gutter-md rounded-md border border-dashed p-gutter-lg transition-colors duration-state-change sm:flex-row ${
            isDragging
              ? "border-light-primary bg-light-surface-container-low"
              : "border-light-outline-variant bg-light-surface-container-lowest hover:border-light-primary"
          }`}
        >
          <div className="flex items-center gap-gutter-md">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded bg-light-surface-container-low text-light-primary">
              <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
                cloud_upload
              </span>
            </span>
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-title text-title-md text-light-on-surface">
                Drag and drop files here to index
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant">
                Supports PDF, DOCX, TXT, and Markdown up to 50 MB per file.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="shrink-0 rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-light-primary transition-colors duration-state-change hover:bg-light-surface-variant"
          >
            <span className="font-label text-label-md">Browse Files</span>
          </button>
        </section>

        <section
          aria-label="Filter and view controls"
          className="flex flex-col justify-between gap-gutter-md md:flex-row md:items-center"
        >
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <Select
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
              aria-label="Filter by file type"
            >
              <option value="all">All File Types</option>
              <option value="PDF">PDF</option>
              <option value="DOCX">DOCX</option>
              <option value="TXT">TXT</option>
              <option value="MD">MD</option>
            </Select>
            <Select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter by processing status"
            >
              <option value="all">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Processing">Processing</option>
              <option value="Uploading">Uploading</option>
              <option value="Failed">Failed</option>
            </Select>
          </div>

          <div
            className="inline-flex items-center self-start rounded border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xs md:self-auto"
            role="group"
            aria-label="View mode"
          >
            <button
              type="button"
              onClick={() => setView("grid")}
              aria-pressed={view === "grid"}
              className={`inline-flex items-center gap-gutter-xs rounded-sm px-gutter-sm py-gutter-xs ${
                view === "grid"
                  ? "bg-light-surface-container-low text-light-primary"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                grid_view
              </span>
              <span className="font-label text-label-md">Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setView("list")}
              aria-pressed={view === "list"}
              className={`inline-flex items-center gap-gutter-xs rounded-sm px-gutter-sm py-gutter-xs ${
                view === "list"
                  ? "bg-light-surface-container-low text-light-primary"
                  : "text-light-on-surface-variant hover:text-light-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                view_list
              </span>
              <span className="font-label text-label-md">List</span>
            </button>
          </div>
        </section>

        {visibleDocuments.length > 0 ? (
          <section ref={menuContainerRef} aria-label="Documents" className={gridClass}>
            {visibleDocuments.map((document) => {
              const isFailed = document.status === "Failed";
              const isMenuOpen = openMenuDocId === document.id;
              const isRenaming = renamingDocId === document.id;
              return (
                <article
                  key={document.id}
                  className="relative flex h-full flex-col justify-between gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-sm"
                >
                  <div className="flex items-start justify-between gap-gutter-sm">
                    <div className="flex min-w-0 flex-1 items-start gap-gutter-sm">
                      <span
                        className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded ${
                          isFailed
                            ? "bg-light-error-container text-light-on-error-container"
                            : "bg-light-surface-container-low text-light-primary"
                        }`}
                      >
                        <span
                          className="material-symbols-outlined text-title-lg"
                          aria-hidden="true"
                        >
                          {isFailed ? "error" : FILE_ICONS[document.type] ?? "description"}
                        </span>
                      </span>
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <form
                            onSubmit={(e) => submitRename(e, document.id)}
                            className="flex items-center gap-gutter-xs"
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              className="w-full rounded border border-light-primary bg-light-surface-container-low px-gutter-sm py-0.5 font-title text-title-sm text-light-on-surface focus:outline-none"
                            />
                            <button
                              type="submit"
                              aria-label="Save name"
                              className="rounded bg-light-primary px-gutter-sm py-0.5 font-label text-label-sm text-light-on-primary"
                            >
                              Save
                            </button>
                          </form>
                        ) : document.status === "Completed" ? (
                          <Link
                            to={`/workspace/${document.id}`}
                            className="block truncate font-title text-title-sm text-light-on-surface hover:text-light-primary"
                          >
                            {document.name}
                          </Link>
                        ) : (
                          <h2 className="truncate font-title text-title-sm text-light-on-surface">
                            {document.name}
                          </h2>
                        )}
                        <p className="font-body text-body-sm tabular-nums text-light-on-surface-variant">
                          {document.size} · {document.date}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-expanded={isMenuOpen}
                      aria-haspopup="menu"
                      onClick={() =>
                        setOpenMenuDocId((prev) =>
                          prev === document.id ? null : document.id,
                        )
                      }
                      aria-label={`More options for ${document.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container-low"
                    >
                      <span
                        className="material-symbols-outlined text-title-lg"
                        aria-hidden="true"
                      >
                        more_horiz
                      </span>
                    </button>

                    {isMenuOpen && (
                      <div
                        role="menu"
                        className="absolute right-gutter-lg top-14 z-20 flex w-48 flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xs shadow-lg"
                      >
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuDocId(null);
                            navigate(`/workspace/${document.id}`);
                          }}
                          className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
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
                            setRenamingDocId(document.id);
                            setRenameValue(document.name);
                          }}
                          className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            edit
                          </span>
                          Rename
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                              onClick={async () => {
                              setOpenMenuDocId(null);
                              try {
                             await reindexDocument(document.id);
                              showToast(`${document.name} reindexed successfully.`);
                             } catch (error) {
                             showToast(error.message || "Reindex failed.");
                               }
                                }}
                          className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            refresh
                          </span>
                          Re-index
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setOpenMenuDocId(null);
                            navigate(`/summaries?doc=${document.id}`);
                          }}
                          className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            summarize
                          </span>
                          Summarize
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={async () => {
                          setOpenMenuDocId(null);

                           if (!window.confirm(`Delete "${document.name}" permanently?`)) {
                           return;
                              }

                              try {
                               await deleteDocument(document.id);
                                showToast(`${document.name} deleted successfully.`);
                              } catch (error) {
                              showToast(error.message || "Document deletion failed.");
                               }
                                 }}
                          className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-error hover:bg-light-error-container/40"
                        >
                          <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                            delete
                          </span>
                          Delete
                        </button>
                      </div>
                    )}
                  </div>

                  {document.status === "Completed" && (
                    <div className="flex items-center justify-between gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-sm">
                      <StatusBadge variant="success" label="Completed" />
                      <Link
                        to={`/workspace/${document.id}`}
                        className="inline-flex items-center gap-gutter-xs rounded bg-light-surface-container-low px-gutter-md py-gutter-xs text-light-primary transition-colors duration-state-change hover:bg-light-surface-variant"
                      >
                        <span className="font-label text-label-md">Open Document</span>
                      </Link>
                    </div>
                  )}

                  {document.status === "Processing" && (
                    <div className="flex items-center justify-between gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-sm">
                      <StatusBadge variant="warning" label="Processing" />
                      <span className="font-body text-body-sm tabular-nums text-light-on-surface-variant">
                        Chunking {document.progress}%
                      </span>
                    </div>
                  )}

                  {document.status === "Uploading" && (
                    <div className="flex flex-col gap-gutter-xs border-t border-light-outline-variant/40 pt-gutter-sm">
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <StatusBadge variant="neutral" dot={false} label="Uploading" />
                        <span className="font-body text-body-sm tabular-nums text-light-on-surface-variant">
                          {document.progress}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-light-surface-container">
                        <div
                          className="h-full rounded-full bg-light-primary transition-all duration-300"
                          style={{ width: `${document.progress}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {document.status === "Failed" && (
                    <div className="flex items-center justify-between gap-gutter-sm border-t border-light-outline-variant/40 pt-gutter-sm">
                      <StatusBadge variant="error" label="Failed" />
                      <button
                        type="button"
                        onClick={async () => {
                         try {
                          await retryDocument(document.id);
                          showToast(`${document.name} reindexed successfully.`);
                         } catch (error) {
                          showToast(error.message || "Retry failed.");
                           }
                             }}
                        className="inline-flex items-center gap-gutter-xs rounded bg-light-surface-container-low px-gutter-md py-gutter-xs text-light-on-surface transition-colors duration-state-change hover:bg-light-surface-variant"
                      >
                        <span className="font-label text-label-md">Retry</span>
                      </button>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        ) : (
          <div className="flex flex-col items-center justify-center gap-gutter-md rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-lowest p-gutter-xl text-center">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
              <span className="material-symbols-outlined text-headline-md" aria-hidden="true">
                search_off
              </span>
            </span>
            <div className="flex max-w-sm flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-sm text-light-on-surface">
                No documents found
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant">
                Try a different search term or clear the file type and status filters.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setTypeFilter("all");
                setStatusFilter("all");
              }}
              className="inline-flex items-center justify-center rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary"
            >
              <span className="font-label text-label-md">Clear Filters</span>
            </button>
          </div>
        )}
      </main>
    </AppLayout>
  );
}
