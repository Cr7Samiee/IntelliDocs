const API_BASE_URL = import.meta.env.VITE_API_URL;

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

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...fetchOptions,
    headers,
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return response.json();
}
