import { apiRequest } from "./api";

export async function fetchNotifications(token, { limit = 50 } = {}) {
  const params = new URLSearchParams();
  params.set("limit", String(limit));

  return apiRequest(`/notifications?${params.toString()}`, { token });
}

export async function fetchUnreadCount(token) {
  return apiRequest("/notifications/unread-count", { token });
}

export async function markNotificationRead(token, notificationId) {
  return apiRequest(`/notifications/${notificationId}/read`, {
    method: "PATCH",
    token,
  });
}

export async function markAllNotificationsRead(token) {
  return apiRequest("/notifications/read-all", {
    method: "POST",
    token,
  });
}

export async function deleteNotification(token, notificationId) {
  return apiRequest(`/notifications/${notificationId}`, {
    method: "DELETE",
    token,
  });
}

export async function clearAllNotifications(token) {
  return apiRequest("/notifications", {
    method: "DELETE",
    token,
  });
}
