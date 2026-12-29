export const DOCUMENTS = [];

export const FILE_ICONS = {
  PDF: "picture_as_pdf",
  DOCX: "article",
  PPTX: "slideshow",
  TXT: "notes",
  MD: "markdown",
};

export function getDocument(id) {
  return DOCUMENTS.find((document) => document.id === id);
}

export function formatStatus(status) {
  if (status === "Completed") return "Indexed";
  return status;
}

export function formatDocumentDate(value) {
  if (!value) return "Unknown date";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);

  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function getStatusVariant(status) {
  switch (status) {
    case "Completed":
    case "Indexed":
      return "success";
    case "Processing":
    case "Uploading":
      return "warning";
    case "Failed":
      return "error";
    default:
      return "neutral";
  }
}
