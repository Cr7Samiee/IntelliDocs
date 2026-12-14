export const DOCUMENTS = [
  {
    id: "enterprise-rag-architecture",
    name: "Enterprise_RAG_Architecture_v2.pdf",
    type: "PDF",
    size: "4.2 MB",
    date: "Dec 12, 2026",
    status: "Completed",
    progress: null,
  },
  {
    id: "q4-customer-research",
    name: "Q4_Customer_Research_Synthesis.docx",
    type: "DOCX",
    size: "1.9 MB",
    date: "Dec 11, 2026",
    status: "Completed",
    progress: null,
  },
  {
    id: "api-security-compliance",
    name: "API_Security_Compliance_2026.pdf",
    type: "PDF",
    size: "8.4 MB",
    date: "Dec 10, 2026",
    status: "Processing",
    progress: 68,
  },
  {
    id: "cs229-machine-learning",
    name: "CS229_Machine_Learning_Notes.pdf",
    type: "PDF",
    size: "12.6 MB",
    date: "Just now",
    status: "Uploading",
    progress: 45,
  },
  {
    id: "scanned-legacy-archive",
    name: "Scanned_Legacy_Archive_1998.pdf",
    type: "PDF",
    size: "24.1 MB",
    date: "Dec 09, 2026",
    status: "Failed",
    progress: null,
  },
  {
    id: "onboarding-knowledge-base",
    name: "Onboarding_Knowledge_Base.md",
    type: "MD",
    size: "420 KB",
    date: "Dec 05, 2026",
    status: "Completed",
    progress: null,
  },
  {
    id: "clinical-trial-summary",
    name: "Clinical_Trial_Summary_Notes.txt",
    type: "TXT",
    size: "1.1 MB",
    date: "Dec 08, 2026",
    status: "Completed",
    progress: null,
  },
];

export const DASHBOARD_DOCUMENT_IDS = [
  "enterprise-rag-architecture",
  "q4-customer-research",
  "api-security-compliance",
  "clinical-trial-summary",
  "onboarding-knowledge-base",
];

export const FILE_ICONS = {
  PDF: "picture_as_pdf",
  DOCX: "article",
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
