import { apiRequest, withTokenRefresh } from "./api";

function authRequest(getToken, requestFn) {
  return withTokenRefresh(getToken, requestFn);
}

export function fetchFlashcardDecks(
  getToken,
  { documentId, signal } = {},
) {
  const query = documentId
    ? `?document_id=${encodeURIComponent(documentId)}`
    : "";

  return authRequest(getToken, (token) =>
    apiRequest(`/flashcards${query}`, {
      token,
      signal,
    }),
  );
}

export function generateFlashcards(
  getToken,
  { documentId, count, modelId, signal } = {},
) {
  return authRequest(getToken, (token) =>
    apiRequest("/flashcards/generate", {
      method: "POST",
      token,
      signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        document_id: documentId,
        count,
        model_id: modelId,
      }),
    }),
  );
}

export function fetchFlashcardDeck(getToken, deckId, { signal } = {}) {
  return authRequest(getToken, (token) =>
    apiRequest(`/flashcards/${encodeURIComponent(deckId)}`, {
      token,
      signal,
    }),
  );
}

export function reviewFlashcard(getToken, cardId, reviewStatus) {
  return authRequest(getToken, (token) =>
    apiRequest(
      `/flashcards/cards/${encodeURIComponent(cardId)}/review`,
      {
        method: "PATCH",
        token,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          review_status: reviewStatus,
        }),
      },
    ),
  );
}

export function deleteFlashcardDeck(getToken, deckId) {
  return authRequest(getToken, (token) =>
    apiRequest(`/flashcards/${encodeURIComponent(deckId)}`, {
      method: "DELETE",
      token,
    }),
  );
}
