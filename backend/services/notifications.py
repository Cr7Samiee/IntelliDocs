from datetime import datetime, timezone
from uuid import uuid4

from services.supabase_client import supabase


class NotificationError(Exception):
    """Raised when a notification cannot be stored or retrieved."""


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_notification(
    user_id: str,
    title: str,
    description: str,
    *,
    notification_type: str = "info",
    link: str | None = None,
) -> dict:
    """
    Create a notification for the given user.

    Returns the inserted notification row.
    """
    if not user_id:
        raise NotificationError("Unable to identify the authenticated user.")

    payload = {
        "id": str(uuid4()),
        "user_id": user_id,
        "title": title,
        "description": description,
        "type": notification_type,
        "read": False,
        "link": link,
        "created_at": _now_iso(),
    }

    try:
        response = (
            supabase.table("notifications")
            .insert(payload)
            .execute()
        )
    except Exception as error:
        print("Notification create error:", repr(error))
        raise NotificationError("Unable to save notification.") from error

    data = getattr(response, "data", None)
    if not data or not isinstance(data, list) or len(data) == 0:
        raise NotificationError("Notification was not created.")

    return data[0]


def list_notifications(user_id: str) -> list[dict]:
    """
    Return all notifications for the user, newest first.
    """
    if not user_id:
        return []

    try:
        response = (
            supabase.table("notifications")
            .select("*")
            .eq("user_id", user_id)
            .order("created_at", desc=True)
            .execute()
        )
    except Exception as error:
        print("Notification list error:", repr(error))
        return []

    data = getattr(response, "data", None)
    return data if isinstance(data, list) else []


def mark_notification_read(user_id: str, notification_id: str) -> bool:
    """Mark a single notification as read."""
    if not user_id or not notification_id:
        return False

    try:
        response = (
            supabase.table("notifications")
            .update({"read": True})
            .eq("id", notification_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        print("Notification mark-read error:", repr(error))
        return False

    return bool(getattr(response, "data", None))


def mark_all_notifications_read(user_id: str) -> int:
    """Mark all of a user's unread notifications as read. Returns count updated."""
    if not user_id:
        return 0

    try:
        response = (
            supabase.table("notifications")
            .update({"read": True})
            .eq("user_id", user_id)
            .eq("read", False)
            .execute()
        )
    except Exception as error:
        print("Notification mark-all-read error:", repr(error))
        return 0

    data = getattr(response, "data", None)
    return len(data) if isinstance(data, list) else 0


def delete_notification(user_id: str, notification_id: str) -> bool:
    """Delete a single notification."""
    if not user_id or not notification_id:
        return False

    try:
        response = (
            supabase.table("notifications")
            .delete()
            .eq("id", notification_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        print("Notification delete error:", repr(error))
        return False

    return bool(getattr(response, "data", None))


def clear_all_notifications(user_id: str) -> int:
    """Delete all notifications for a user. Returns count deleted."""
    if not user_id:
        return 0

    try:
        response = (
            supabase.table("notifications")
            .delete()
            .eq("user_id", user_id)
            .execute()
        )
    except Exception as error:
        print("Notification clear-all error:", repr(error))
        return 0

    data = getattr(response, "data", None)
    return len(data) if isinstance(data, list) else 0


def unread_count(user_id: str) -> int:
    """Return the number of unread notifications for a user."""
    if not user_id:
        return 0

    try:
        response = (
            supabase.table("notifications")
            .select("id", count="exact")
            .eq("user_id", user_id)
            .eq("read", False)
            .execute()
        )
    except Exception as error:
        print("Notification unread-count error:", repr(error))
        return 0

    return getattr(response, "count", 0) or 0
