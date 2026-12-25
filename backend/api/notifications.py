from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel

from services.clerk_auth import get_current_user
from services.notifications import (
    clear_all_notifications,
    create_notification,
    delete_notification,
    list_notifications,
    mark_all_notifications_read,
    mark_notification_read,
    unread_count,
)

router = APIRouter(prefix="/notifications", tags=["Notifications"])


class NotificationResponse(BaseModel):
    id: str
    user_id: str
    title: str
    description: str
    type: str
    read: bool
    link: str | None = None
    created_at: str


class NotificationCreate(BaseModel):
    title: str
    description: str
    type: str = "info"
    link: str | None = None


@router.get("", response_model=list[NotificationResponse])
def get_notifications(
    current_user: dict = Depends(get_current_user),
    limit: int = Query(default=50, ge=1, le=100),
):
    """Return the authenticated user's notifications, newest first."""
    user_id = current_user["clerk_user_id"]

    notifications = list_notifications(user_id)
    return notifications[:limit]


@router.get("/unread-count")
def get_unread_count(
    current_user: dict = Depends(get_current_user),
):
    """Return the number of unread notifications."""
    user_id = current_user["clerk_user_id"]
    return {"unread_count": unread_count(user_id)}


@router.patch("/{notification_id}/read")
def mark_read(
    notification_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Mark a notification as read."""
    user_id = current_user["clerk_user_id"]

    ok = mark_notification_read(user_id, notification_id)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )

    return {"success": True}


@router.post("/read-all")
def mark_all_read(
    current_user: dict = Depends(get_current_user),
):
    """Mark all of the user's notifications as read."""
    user_id = current_user["clerk_user_id"]
    updated = mark_all_notifications_read(user_id)
    return {"success": True, "updated": updated}


@router.delete("/{notification_id}")
def delete_one(
    notification_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Delete a single notification."""
    user_id = current_user["clerk_user_id"]

    ok = delete_notification(user_id, notification_id)
    if not ok:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Notification not found.",
        )

    return {"success": True}


@router.delete("")
def clear_all(
    current_user: dict = Depends(get_current_user),
):
    """Delete all of the user's notifications."""
    user_id = current_user["clerk_user_id"]
    deleted = clear_all_notifications(user_id)
    return {"success": True, "deleted": deleted}


# ================================================================
# INTERNAL: Create notification (called by other services)
# ================================================================

class InternalNotificationCreate(BaseModel):
    user_id: str
    title: str
    description: str
    type: str = "info"
    link: str | None = None


@router.post("/internal", status_code=status.HTTP_204_NO_CONTENT)
def internal_create_notification(
    request: InternalNotificationCreate,
):
    """Internal endpoint to create a notification for any user."""
    try:
        create_notification(
            user_id=request.user_id,
            title=request.title,
            description=request.description,
            notification_type=request.type,
            link=request.link,
        )
    except Exception:
        # Internal endpoint: swallow errors so it doesn't break the caller.
        pass

    return None
