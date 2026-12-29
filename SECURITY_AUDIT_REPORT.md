# IntelliDocs — Multi-User Data Isolation & Authorization Audit

**Project:** `/home/samiee/IntelliDocs`
**Audit type:** Audit-only (read-only). No files were modified. No real user data was deleted or modified. No secrets are disclosed in this report.
**Date:** Mon Dec 21 2026

## 1. Scope & Methodology

I inspected all backend and frontend source code, ran safe read-only tests against the local FastAPI backend (no data writes), and reviewed configuration. The audit verifies whether two different Clerk accounts have completely separate data in Supabase and Supabase Storage.

**What was executed (safe, read-only):**
- `GET /auth/me` without an Authorization header → HTTP 401
- `GET /auth/me` with a fake/invalid bearer token → HTTP 401 `"Invalid authentication token."`
- `GET /supabase-health` without any authentication → HTTP 200 (no authorization check performed)

**What was NOT executed and why:**
- No two real Clerk test accounts exist in this environment, and I was instructed not to invent credentials or modify production data. Multi-user end-to-end tests (Account A vs Account B) therefore could not be executed. A manual test procedure is provided in Section 6.
- The backend has no document/upload/download/delete endpoints (`backend/api/documents.py` and `backend/api/chat.py` are empty files, 0 lines, and are not mounted in `main.py`), so document-level authorization could not be exercised.

## 2. Architecture Summary (relevant to authorization)

| Layer | Technology | Authorization-relevant detail |
|---|---|---|
| Frontend | React + Vite, `@clerk/react` | All document data is **mock data held in browser `localStorage`** (`src/context/WorkspaceProvider.jsx`, seeded from `src/data/documents.js`). There is **no Supabase client in the frontend** (`@supabase/supabase-js` is not a dependency). `src/services/api.js` only calls `/health`. |
| Backend | FastAPI | Routes: `/`, `/health`, `/about`, `/auth/me`, `/auth/sync`, `/supabase-health`. `api/documents.py` and `api/chat.py` are empty; `api/routes/` is empty. **No document CRUD, upload, download, or delete endpoints exist.** |
| Auth | Clerk | `backend/services/clerk_auth.py` verifies Clerk JWTs via PyJWKClient (RS256), checks issuer, requires `exp`/`iat`/`iss`/`sub`, checks `azp` (authorized party). Identity is derived from the verified `sub` claim. |
| Database / Storage | Supabase (PostgreSQL + pgvector + Supabase Storage) | `backend/services/supabase_client.py` builds a **single shared backend Supabase client** using `SUPABASE_URL` + `SUPABASE_KEY` (41-char `sb_*` key; role — anon vs service_role — cannot be determined statically because it is not a JWT). The same key is used for every operation; **no per-user JWT is forwarded to Supabase**. No SQL schema, migrations, or RLS policies exist in the repository. |

## 3. Executive Findings

1. **No document/file authorization layer exists.** Because `backend/api/documents.py` and `backend/api/chat.py` are empty and unmounted, there are no endpoints through which Account A or Account B can create, view, upload, download, modify, or delete documents or files. Every Account A/B functional requirement below is therefore **NOT TESTED** (not because it passed, but because there is nothing to test).
2. **Frontend data is shared localStorage, not per-account.** Documents, user profile, and preferences are stored under fixed `localStorage` keys (`intellidocs_documents`, `intellidocs_user`, etc.) scoped to the browser origin, **not** to the Clerk user ID. If Account A and Account B sign in from the same browser, they see the same mock documents — a data-isolation gap that must be fixed before any real multi-user use.
3. **Clerk JWT verification is properly implemented** (signature, issuer, required claims, `azp`). Identity comes from the verified `sub` claim, not frontend-supplied user IDs. This is a positive finding (verified at runtime: missing/invalid tokens return 401).
4. **`/supabase-health` is unauthenticated.** It returns 200 without any Authorization header and queries Supabase using the backend's privileged key. Minor information exposure; should require authentication or be removed.
5. **Single shared Supabase key with no per-user context.** Row-Level Security (RLS) cannot be evaluated because no schema/RLS policies exist in the repo and the key type (anon vs service_role) cannot be determined statically. If this is a service_role key, RLS would be fully bypassed once document endpoints are added.

## 4. Audit Results Table

| Security requirement | Account A result | Account B result | Evidence | Status |
|---|---|---|---|---|
| Account A signs up / logs in | — | — | Clerk sign-up/login pages exist (`frontend/src/pages/Signup.jsx`, `Login.jsx`) using `@clerk/react`; no backend involvement needed for Clerk session. | NOT TESTED |
| Account B signs up / logs in | — | — | Same as above. | NOT TESTED |
| Account A can create and view its own documents | — | — | No document endpoints exist (`backend/api/documents.py` is empty, unmounted). Frontend uses mock localStorage data. | NOT TESTED |
| Account B can create and view its own documents | — | — | Same as above. | NOT TESTED |
| Account A can upload and delete its own files | — | — | No upload/delete endpoints exist. Frontend `uploadDocuments`/`deleteDocument` only mutate local state/localStorage (`WorkspaceProvider.jsx` lines 532-578). No Supabase Storage calls. | NOT TESTED |
| Account B can upload and delete its own files | — | — | Same as above. | NOT TESTED |
| Account A cannot access Account B's documents | — | — | No document-read endpoint exists to enforce or violate this. Frontend localStorage is shared per origin, so same-browser use would expose both accounts' mock data (see Finding 2). | NOT TESTED |
| Account B cannot access Account A's documents | — | — | Same as above. | NOT TESTED |
| Account A cannot download/modify/delete Account B's files | — | — | No file endpoints exist; Supabase Storage is not used by the frontend or backend. | NOT TESTED |
| Account B cannot download/modify/delete Account A's files | — | — | Same as above. | NOT TESTED |
| Account A cannot access Account B's profile/private info | — | — | Profile comes from Clerk `useUser()` and `/auth/sync` (protected). No cross-account profile endpoint exists. | NOT TESTED |
| Account B cannot access Account A's profile/private info | — | — | Same as above. | NOT TESTED |
| Clerk JWT verification | PASS | PASS | `backend/services/clerk_auth.py`: PyJWKClient RS256 verification, issuer check, required `exp`/`iat`/`iss`/`sub`, `azp` check. Runtime executed: missing token → 401; fake token → 401 `"Invalid authentication token."` | PASS |
| User identity derived from verified JWT (not frontend-supplied) | PASS | PASS | `get_current_user` reads `payload.get("sub")` from the verified Clerk JWT (`clerk_auth.py` line 74) and returns it as `clerk_user_id`. Endpoints never accept a user ID from the request body/query. | PASS |
| Every database query filtered by user ownership | FAIL (no enforcement exists) | FAIL (no enforcement exists) | No document queries exist at all (`api/documents.py` empty). Supabase client uses one shared key for all operations; no `user_id`/`clerk_user_id` filter is applied anywhere. No RLS policies/schema in repo. | FAIL |
| Document ID / unauthorized access attempts (IDOR) | NOT TESTED | NOT TESTED | No document endpoints or document IDs exist to attempt unauthorized access against. | NOT TESTED |
| Supabase Storage bucket privacy & file path isolation | NOT TESTED | NOT TESTED | Supabase Storage is not used anywhere in the frontend or backend code. No bucket names, folder paths, or storage policies exist in the repo. | NOT TESTED |
| Upload / download / update / delete authorization | FAIL (no endpoints exist) | FAIL (no endpoints exist) | `api/documents.py` and `api/chat.py` are empty; no upload/download/update/delete routes are mounted in `main.py`. | FAIL |
| API endpoints checked for IDOR | NOT TESTED | NOT TESTED | Only six backend routes exist, none are document/resource endpoints that could suffer IDOR. | NOT TESTED |
| Service-role Supabase access protected by backend auth | NOT TESTED (risk identified) | NOT TESTED (risk identified) | `services/supabase_client.py` creates one client with `SUPABASE_KEY` (41-char `sb_*` key; cannot determine anon vs service_role statically). `/supabase-health` calls Supabase with zero authentication (executed: returns 200 without auth). | NOT TESTED |
| Unauthorized requests return 401/403/404 | 401: PASS | 401: PASS | `/auth/me` without token → 401; with fake token → 401 (executed). No 403/404 authorization responses exist because no authorized resource endpoints exist. | PASS (401 only); 403/404 NOT TESTED |

## 5. Vulnerabilities & Recommended Fixes

### V-1: No document/file authorization layer exists (GAP)
**Severity:** High
**Location:** `backend/api/documents.py` (empty), `backend/api/chat.py` (empty), `backend/main.py` (no document routes mounted)
**Description:** Account A and Account B data isolation cannot be enforced because there are no endpoints to create, read, upload, download, modify, or delete documents or files. Supabase Storage is referenced in the README but never used in code.
**Fix:** Implement document endpoints under a dependency that resolves the Clerk user ID from the verified JWT (`get_current_user`), and filter every Supabase query by `clerk_user_id` (e.g. `supabase.table("documents").select("*").eq("user_id", current_user["clerk_user_id"])`). Before writing code, define the `documents` table schema with a `user_id` column and enable RLS with a policy such as `auth.uid() = user_id` (or filter by Clerk ID in the application layer if Supabase Auth is not used for DB auth).

### V-2: Frontend localStorage is shared across Clerk accounts (data leakage)
**Severity:** High
**Location:** `frontend/src/context/WorkspaceProvider.jsx` (STORAGE_KEYS lines 8-14, state initialization lines 212-240)
**Description:** Documents, profile, and preferences are persisted under fixed `localStorage` keys scoped to the browser origin, not the Clerk user. Two accounts signing into the same browser see each other's mock documents and profile (`intellidocs_user`, `intellidocs_documents`).
**Fix:** Scope `localStorage` keys by Clerk user ID (e.g. `intellidocs_documents_<clerkUser.id>`) or, preferably, replace mock data with real backend API calls that are authorized per Clerk user. Clear account-scoped storage on sign-out.

### V-3: Single shared Supabase key, no per-user context / possible RLS bypass
**Severity:** High
**Location:** `backend/services/supabase_client.py`
**Description:** All Supabase operations use one backend key (`SUPABASE_KEY`). The key's role (anon vs service_role) cannot be determined statically (it is an opaque `sb_*` key, not a JWT). If it is the service_role key, Row-Level Security is bypassed entirely. No per-user JWT is forwarded to Supabase, so Supabase cannot enforce per-row ownership.
**Fix:** Confirm `SUPABASE_KEY` is the **anon** key for frontend-style requests, or pass the verified Clerk/Supabase user JWT to Supabase per request so RLS applies. If a service_role key is needed for admin operations, wrap it behind strict backend authorization checks and never expose it to clients. Store key type documentation in the repo.

### V-4: Unauthenticated `/supabase-health` endpoint
**Severity:** Low
**Location:** `backend/main.py` lines 64-79
**Description:** Returns HTTP 200 without any Authorization header and queries the `users` table using the privileged backend key (executed during this audit).
**Fix:** Protect with `Depends(get_current_user)` or remove the endpoint. If kept, return only a static "ok" without touching the database.

### V-5: Missing 403/404 authorization patterns
**Severity:** Medium
**Location:** All backend routes
**Description:** Only 401 responses exist (missing/invalid Clerk token). Once document endpoints are added, ownership failures must return 403 (authenticated but not authorized) or 404 (to avoid leaking resource existence), never 200 with another user's data.
**Fix:** Implement explicit ownership checks; return 403 when the authenticated Clerk user does not own the requested resource, and consider 404 for IDOR resistance.

## 6. Manual Multi-User Test Procedure (when two real Clerk accounts are available)

I was unable to execute end-to-end Account A vs Account B tests because no real test accounts exist in this environment and I was instructed not to invent credentials or modify production data. To verify data isolation manually:

1. **Create two Clerk accounts** in your Clerk dashboard (or via the `/signup` page) — Account A and Account B, using two different email addresses. Do not reuse existing user credentials.
2. **Sign in as Account A** in Browser 1 (or an incognito window). Create a document (once upload endpoints exist) and note its document ID. Attempt to view/download/update/delete Account B's document ID by guessing or capturing B's ID — expect 403/404, never 200 with B's data.
3. **Sign in as Account B** in Browser 2 (separate incognito profile, so localStorage/Clerk sessions do not collide). Repeat the same attempts against Account A's document ID.
4. **Verify per-request identity:** Confirm each backend request carries the Clerk JWT (`Authorization: Bearer <token>`) obtained from `clerk.getToken()`, and that the backend derives the user ID from the JWT `sub` claim only — never from a frontend-supplied `user_id` parameter.
5. **Verify Supabase Storage:** Confirm files are stored under user-scoped paths (e.g. `<clerk_user_id>/<file_id>`) and that signed URLs for another user's path return 403/404.
6. **Verify responses:** Missing token → 401; invalid/expired token → 401; authenticated but unauthorized access to another user's resource → 403 (or 404).

## 7. Conclusion

**Clerk authentication is correctly implemented** on the endpoints that exist (JWT signature/issuer/claims/`azp` verification; identity from verified `sub`; 401 on missing/invalid tokens). However, **no data-isolation or authorization controls exist for documents or files**, because the backend has no document/upload/download/delete endpoints and the frontend stores all data in shared browser localStorage. Until document endpoints are added with Clerk-user ownership filtering (and Supabase RLS or equivalent), Account A and Account B cannot be said to have separate data in Supabase or Supabase Storage.

**Overall status:** NOT TESTED for functional multi-user requirements (no endpoints / no accounts); PASS for Clerk JWT verification and 401 responses; FAIL/GAP for ownership-based authorization of documents and files.
