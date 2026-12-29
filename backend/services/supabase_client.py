import os
import re
from pathlib import Path
from dotenv import load_dotenv
from supabase import create_client, Client

# Load backend/.env reliably
BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _get_clean_env(name: str) -> str | None:
    """Read an env var, tolerating whitespace, quotes, or a copied NAME= prefix."""
    value = os.getenv(name)
    if value is None:
        return None

    value = value.strip()
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
        value = value[1:-1].strip()

    prefix = f"{name}="
    if value.upper().startswith(prefix.upper()):
        value = value.split("=", 1)[1].strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {'"', "'"}:
            value = value[1:-1].strip()

    return value


SUPABASE_URL = _get_clean_env("SUPABASE_URL")
SUPABASE_KEY = _get_clean_env("SUPABASE_KEY")

if not SUPABASE_URL or not SUPABASE_KEY:
    raise ValueError("Supabase credentials are missing!")

if not re.match(r"^https?://", SUPABASE_URL):
    if SUPABASE_URL.startswith(("postgres://", "postgresql://")):
        raise ValueError(
            "SUPABASE_URL is set to a Postgres connection string. "
            "Use the Supabase Project URL instead "
            "(https://<project-ref>.supabase.co)."
        )

    raise ValueError(
        "SUPABASE_URL must start with http:// or https:// "
        f"(received value starting with {SUPABASE_URL[:20]!r})."
    )

supabase: Client = create_client(
    SUPABASE_URL,
    SUPABASE_KEY
)
