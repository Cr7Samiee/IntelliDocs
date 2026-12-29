import { useEffect } from "react";

export default function UploadProgressModal({
  isOpen,
  tasks = [],
  onCancel,
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onCancel?.();
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const activeTasks = tasks.filter(
    (task) => task.status !== "Failed" && task.uploadStage !== "failed",
  );
  const currentTask =
    activeTasks.find((task) => task.uploadStage === "uploading") ||
    activeTasks[0] ||
    null;
  const totalCount = activeTasks.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-progress-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-gutter-md backdrop-blur-[1px]"
    >
      <div className="relative flex w-full max-w-md flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg shadow-xl sm:p-gutter-xl">
        <button
          type="button"
          onClick={onCancel}
          aria-label="Cancel upload"
          title="Cancel upload"
          className="absolute right-gutter-md top-gutter-md inline-flex h-8 w-8 items-center justify-center rounded text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-on-surface"
        >
          <span
            className="material-symbols-outlined text-title-lg"
            aria-hidden="true"
          >
            close
          </span>
        </button>

        <div className="flex flex-col items-center gap-gutter-md pt-gutter-xs text-center">
          <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
            <span
              className="h-6 w-6 animate-spin rounded-full border-2 border-light-primary/30 border-t-light-primary"
              aria-hidden="true"
            />
          </span>

          <div className="flex flex-col gap-gutter-xs">
            <h2
              id="upload-progress-title"
              className="font-headline text-headline-sm text-light-on-surface"
            >
              {totalCount > 1
                ? `Uploading ${totalCount} Documents`
                : "Uploading Document"}
            </h2>
            <p className="max-w-xs truncate font-body text-body-md text-light-on-surface-variant">
              {currentTask?.name || "Sending file to server..."}
            </p>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Please wait while your document is uploaded and prepared for
              indexing.
            </p>
          </div>

          <div
            className="h-2 w-full overflow-hidden rounded-full bg-light-surface-container"
            role="progressbar"
            aria-label="Upload in progress"
          >
            <div className="h-full w-1/2 animate-pulse rounded-full bg-light-primary" />
          </div>
        </div>
      </div>
    </div>
  );
}
