from services.supabase_client import supabase


BUCKET_NAME = "documents"


def _coerce_size(value):
    """Return a non-negative integer byte size or None when invalid."""
    if value is None or isinstance(value, bool):
        return None

    try:
        size = int(value)
    except (TypeError, ValueError):
        return None

    return size if size >= 0 else None


def _get_storage_bucket(storage=None):
    if storage is not None:
        return storage

    return supabase.storage.from_(BUCKET_NAME)


def resolve_document_size(document: dict, user_id: str, storage=None):
    """
    Resolve a document's actual size for the authenticated owner.

    Uses the stored `size_bytes` value when present and positive. Legacy
    rows with a missing/zero size are resolved from Supabase Storage
    metadata, but only when the stored path belongs to the same user's
    folder. This prevents cross-user metadata lookups even if a legacy
    row contains another path.
    """
    if not isinstance(document, dict) or not user_id:
        return None

    # Defense in depth: never use a row explicitly tagged with another user.
    if (
        document.get("user_id") is not None
        and str(document.get("user_id")) != str(user_id)
    ):
        return None

    stored_size = _coerce_size(document.get("size_bytes"))

    if stored_size is not None and stored_size > 0:
        return stored_size

    file_path = str(document.get("file_path") or "").strip()

    if not file_path:
        return None

    # Never inspect storage objects outside the authenticated user's
    # owned folder prefix.
    if not file_path.startswith(f"{user_id}/"):
        return None

    try:
        metadata = _get_storage_bucket(storage).info(file_path)
    except Exception as error:
        print("Storage metadata lookup error:", repr(error))
        return None

    if not isinstance(metadata, dict):
        return None

    size = _coerce_size(metadata.get("size"))

    if size is None:
        nested_metadata = metadata.get("metadata")

        if isinstance(nested_metadata, dict):
            size = _coerce_size(nested_metadata.get("size"))

    return size


def resolve_documents_storage(
    user_id: str,
    documents: list[dict],
    storage=None,
):
    """
    Resolve sizes for a user's own documents and compute total storage.

    `storage_used` is only a numeric byte total when every owned document
    had a determinable size. If any document size cannot be determined,
    `storage_used` is None so callers never silently report a misleading
    zero or partial total as complete.
    """
    resolved_documents = []
    known_bytes = 0
    unmeasured_document_ids = []

    for document in documents or []:
        size = resolve_document_size(
            document,
            user_id,
            storage=storage,
        )

        resolved_document = dict(document)
        resolved_document["size_bytes"] = size
        resolved_documents.append(resolved_document)

        if size is None:
            unmeasured_document_ids.append(
                str(document.get("id") or "")
            )
        else:
            known_bytes += size

    complete = len(unmeasured_document_ids) == 0

    return {
        "documents": resolved_documents,
        "known_bytes": known_bytes,
        "complete": complete,
        "unmeasured_document_ids": unmeasured_document_ids,
        "storage_used": known_bytes if complete else None,
    }
