import { apiRequest, withTokenRefresh } from "./api";

function authRequest(getToken, requestFn) {
  return withTokenRefresh(getToken, requestFn);
}

export function generateQuiz(
  getToken,
  { documentId, count, difficulty, modelId, signal } = {},
) {
  return authRequest(getToken, (token) =>
    apiRequest("/quizzes/generate", {
      method: "POST",
      token,
      signal,
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        document_id: documentId,
        count,
        difficulty,
        model_id: modelId,
      }),
    }),
  );
}
