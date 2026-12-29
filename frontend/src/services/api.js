const API_BASE_URL = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export async function apiRequest(endpoint, options = {}) {
  const { token, ...fetchOptions } = options;
  const headers = {
    ...fetchOptions.headers,
  };

  // Attach Clerk Bearer token for protected endpoints when provided.
  // Public endpoints (e.g. /health) are called without a token.
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers,
    });
  } catch (cause) {
    if (cause?.name === "AbortError") {
      const error = new Error("Request cancelled.");
      error.name = "AbortError";
      error.cause = cause;
      throw error;
    }

    const error = new Error("Network error. Check your connection and try again.");
    error.cause = cause;
    throw error;
  }

  if (!response.ok) {
    let detail = "";

    try {
      const contentType = response.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        const data = await response.json();
        detail = data?.detail || data?.message || "";
      }
    } catch {
      // Ignore unreadable error bodies.
    }

    const error = new Error(detail || `API request failed: ${response.status}`);
    error.status = response.status;
    throw error;
  }

  if (response.status === 204) return null;

  return response.json();
}

/**
 * Execute an authenticated request, refreshing the Clerk token once on HTTP 401.
 */
export async function withTokenRefresh(getToken, requestFn, { onToken } = {}) {
  const token = await getToken();

  if (!token) {
    throw new Error("Authentication token unavailable.");
  }

  onToken?.(token);

  try {
    return await requestFn(token);
  } catch (error) {
    if (error?.status !== 401) {
      throw error;
    }

    const freshToken = await getToken({ skipCache: true }).catch(() => null);
    if (!freshToken) {
      throw error;
    }

    onToken?.(freshToken);
    return requestFn(freshToken);
  }
}
