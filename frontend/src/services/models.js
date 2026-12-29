import { apiRequest } from "./api";

export const DEFAULT_AI_MODEL_ID = "llama3.1:8b";

export async function fetchAiModels(token) {
  return apiRequest("/ai/models", { token });
}

export async function saveAiModelPreference(token, defaultModel) {
  return apiRequest("/ai/preferences", {
    method: "PUT",
    token,
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      default_model: defaultModel,
    }),
  });
}
