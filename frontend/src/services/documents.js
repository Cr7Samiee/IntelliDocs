import { apiRequest } from "./api";

export async function fetchDocumentContent(token, documentId, { signal } = {}) {
  return apiRequest(`/documents/${documentId}/content`, {
    token,
    signal,
  });
}
