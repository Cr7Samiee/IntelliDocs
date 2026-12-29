import { apiRequest } from "./api";

export async function fetchConversations(token) {
  return apiRequest("/chat/conversations", { token });
}

export async function fetchConversation(token, conversationId) {
  return apiRequest(`/chat/conversations/${conversationId}`, {
    token,
  });
}

export async function createConversation(
  token,
  title = "New Conversation",
  { signal } = {},
) {
  return apiRequest("/chat/conversations", {
    method: "POST",
    token,
    signal,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ title }),
  });
}

export async function sendChatMessage(
  token,
  conversationId,
  question,
  documentId = null,
  matchCount = 5,
  { signal, requestId, model } = {},
) {
  return apiRequest(
    `/chat/conversations/${conversationId}/messages`,
    {
      method: "POST",
      token,
      signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        question,
        document_id: documentId,
        match_count: matchCount,
        request_id: requestId,
        model: model ?? null,
      }),
    },
  );
}

export async function cancelChatRequest(token, requestId) {
  return apiRequest(`/chat/requests/${requestId}/cancel`, {
    method: "POST",
    token,
  });
}

export async function updateConversation(token, conversationId, updates) {
  return apiRequest(`/chat/conversations/${conversationId}`, {
    method: "PATCH",
    token,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(updates),
  });
}

export async function deleteConversation(token, conversationId) {
  return apiRequest(`/chat/conversations/${conversationId}`, {
    method: "DELETE",
    token,
  });
}
