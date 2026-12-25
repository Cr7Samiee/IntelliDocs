-- IntelliDocs Multi-Model AI Engine migration
-- Apply this before enabling the multi-model UI/backend in production.
-- Safe and non-destructive: adds nullable/defaulted columns only.

-- Per-user default AI model preference.
-- Existing users automatically receive Llama 3.1 8B as their default.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS ai_model_preference TEXT NOT NULL
  DEFAULT 'llama3.1:8b';

-- Model that generated each new assistant message.
-- Nullable so existing chat history remains valid and readable.
ALTER TABLE public.chat_messages
  ADD COLUMN IF NOT EXISTS model TEXT;

-- Refresh PostgREST schema cache so the new columns are immediately visible.
NOTIFY pgrst, 'reload schema';
