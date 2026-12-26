import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import { apiRequest, withTokenRefresh } from "../services/api";
import {
  DEFAULT_AI_MODEL_ID,
  fetchAiModels,
  saveAiModelPreference,
} from "../services/models";
import {
  clearAllNotifications,
  deleteNotification,
  fetchNotifications,
  fetchUnreadCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notifications";
import { formatDocumentDate } from "../data/documents";
import { formatBytes } from "../utils/formatBytes";
import { WorkspaceContext } from "./workspaceContext";

const STORAGE_KEYS = {
  user: "intellidocs_user",
  preferences: "intellidocs_preferences",
  notifications: "intellidocs_notifications",
  chats: "intellidocs_chats",
};

const DEFAULT_USER = {};

const DEFAULT_PREFERENCES = {
  theme: "dark",
  themeVersion: 2,
  defaultDocView: "grid",
  ai: {
    responseStyle: "balanced",
    topK: 5,
    showCitations: true,
    defaultSummaryFormat: "executive",
    defaultMcqCount: 5,
    defaultMcqDifficulty: "medium",
  },
  notifications: {
    indexingComplete: true,
    processingErrors: true,
    weeklyDigest: false,
  },
};

const INITIAL_NOTIFICATIONS = [];
const INITIAL_CHATS = [];

function readStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;

    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function wait(milliseconds) {
  return new Promise((resolve) => {
    window.setTimeout(resolve, milliseconds);
  });
}

function getFileType(fileName) {
  const ext = fileName.split(".").pop()?.toUpperCase();

  if (["PDF", "DOCX", "PPTX", "TXT", "MD"].includes(ext)) {
    return ext;
  }

  return "PDF";
}

function mapDocument(doc) {
  const statusMap = {
    processed: "Completed",
    processing: "Processing",
    uploading: "Uploading",
    failed: "Failed",
  };

  return {
    id: doc.id,
    name: doc.filename,
    type: doc.file_type?.toUpperCase() ?? getFileType(doc.filename),
    createdAt: doc.created_at,
    date: doc.created_at
      ? formatDocumentDate(doc.created_at)
      : "—",
    status: statusMap[doc.status] ?? "Processing",
    sizeBytes: doc.size_bytes ?? null,
    size:
      doc.size_bytes != null
        ? formatBytes(doc.size_bytes)
        : "—",
    progress: doc.status === "processing" ? 50 : 100,
  };
}

export function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(() =>
    readStorage(STORAGE_KEYS.user, DEFAULT_USER),
  );

  const [preferences, setPreferences] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.preferences, {});
    const needsThemeMigration = saved?.themeVersion !== DEFAULT_PREFERENCES.themeVersion;

    return {
      ...DEFAULT_PREFERENCES,
      ...saved,
      theme: needsThemeMigration
        ? DEFAULT_PREFERENCES.theme
        : (saved?.theme ?? DEFAULT_PREFERENCES.theme),
      themeVersion: DEFAULT_PREFERENCES.themeVersion,
      ai: {
        ...DEFAULT_PREFERENCES.ai,
        ...(saved?.ai ?? {}),
      },
      notifications: {
        ...DEFAULT_PREFERENCES.notifications,
        ...(saved?.notifications ?? {}),
      },
    };
  });

  // Documents are now loaded from the backend, not localStorage.
  const [documents, setDocuments] = useState([]);

  const [documentsLoading, setDocumentsLoading] = useState(true);
  const [documentsError, setDocumentsError] = useState(null);

  // Local upload tasks are shown immediately while each file uploads so the
  // library never appears idle or hides a file that failed to upload.
  const [uploadTasks, setUploadTasks] = useState([]);
  const uploadRunRef = useRef(0);

  const [aiModels, setAiModels] = useState([]);
  const [aiModelsLoading, setAiModelsLoading] = useState(false);
  const [aiModelsError, setAiModelsError] = useState(null);
  const [userDefaultAiModel, setUserDefaultAiModel] = useState(
    DEFAULT_AI_MODEL_ID,
  );
  const [ollamaAvailable, setOllamaAvailable] = useState(null);
  const [ollamaError, setOllamaError] = useState(null);

  const [notifications, setNotifications] = useState(() =>
    readStorage(STORAGE_KEYS.notifications, INITIAL_NOTIFICATIONS),
  );

  const [chats, setChats] = useState(() =>
    readStorage(STORAGE_KEYS.chats, INITIAL_CHATS),
  );

  const {
    isSignedIn,
    isLoaded,
    getToken,
    signOut: clerkSignOut,
  } = useAuth();

  const { user: clerkUser, isLoaded: isUserLoaded } = useUser();
  const clerkUserId = clerkUser?.id ?? null;
  const clerkUserIdRef = useRef(clerkUserId);
  clerkUserIdRef.current = clerkUserId;

  const getTokenRef = useRef(getToken);
  getTokenRef.current = getToken;

  const fetchNotificationsRef = useRef(null);

  const clerkUserRef = useRef(clerkUser);
  clerkUserRef.current = clerkUser;

  const [profileSyncedFor, setProfileSyncedFor] = useState(null);
  const [profileSyncError, setProfileSyncError] = useState("");
  const [syncRetry, setSyncRetry] = useState(0);

  // ==============================
  // THEME
  // ==============================

  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      preferences.theme === "dark",
    );
  }, [preferences.theme]);

  // ==============================
  // CLERK PROFILE SYNCHRONIZATION
  // ==============================

  useEffect(() => {
    if (!isLoaded || !isUserLoaded) return;

    let cancelled = false;

    if (!isSignedIn || !clerkUserId) {
      uploadRunRef.current += 1;
      setUser({});
      setDocuments([]);
      setUploadTasks([]);
      setDocumentsLoading(false);
      setDocumentsError(null);

      try {
        window.localStorage.removeItem(STORAGE_KEYS.user);
      } catch {
        // Ignore storage errors.
      }

      setProfileSyncError("");
      setProfileSyncedFor("signed-out");
      return;
    }

    // Avoid re-synchronizing if this user is already synced and no manual retry was requested.
    if (profileSyncedFor === clerkUserId && syncRetry === 0) {
      return;
    }

    async function synchronizeProfile() {
      try {
        setProfileSyncError("");

        const API_URL = (
          import.meta.env.VITE_API_URL || "http://localhost:8000"
        ).replace(/\/+$/, "");

        async function requestProfileSync(authToken) {
          return fetch(`${API_URL}/auth/sync`, {
            method: "POST",
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
          });
        }

        const maxAttempts = 3;
        let lastError = null;
        let synced = false;

        for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
          if (cancelled) return;

          try {
            const fetchToken = getTokenRef.current;
            let token = await fetchToken();

            if (!token) {
              token = await fetchToken({ skipCache: true });
            }

            if (!token) {
              throw new Error(
                "Unable to obtain Clerk authentication token.",
              );
            }

            let response = await requestProfileSync(token);

            // A cached Clerk token can be stale after key rotation or tab
            // suspension. Retry once with a freshly minted session token.
            if (response.status === 401) {
              const freshToken = await fetchToken({ skipCache: true });

              if (freshToken && freshToken !== token) {
                response = await requestProfileSync(freshToken);
              }
            }

            if (!response.ok) {
              const result = await response.json().catch(() => ({}));
              const error = new Error(
                result.detail || "Failed to synchronize your account.",
              );
              error.status = response.status;
              throw error;
            }

            synced = true;
            break;
          } catch (error) {
            lastError = error;

            const isTransient =
              !error.status || error.status >= 500 || error.status === 401 || error.status === 429;

            if (isTransient && attempt < maxAttempts - 1) {
              await wait(600 * (attempt + 1));
              continue;
            }

            throw error;
          }
        }

        if (!synced && lastError) {
          throw lastError;
        }

        const activeClerkUser = clerkUserRef.current;
        if (!activeClerkUser) {
          throw new Error("User session unavailable.");
        }

        const primaryEmail =
          activeClerkUser.primaryEmailAddress?.emailAddress ??
          activeClerkUser.emailAddresses?.[0]?.emailAddress ??
          "";

        const fullName =
          activeClerkUser.fullName ||
          [activeClerkUser.firstName, activeClerkUser.lastName]
            .filter(Boolean)
            .join(" ") ||
          primaryEmail.split("@")[0] ||
          "User";

        const nextUser = {
          id: activeClerkUser.id,
          name: fullName,
          email: primaryEmail,
          avatar: activeClerkUser.imageUrl || "",
        };

        if (cancelled) return;

        setUser(nextUser);

        try {
          window.localStorage.setItem(
            STORAGE_KEYS.user,
            JSON.stringify(nextUser),
          );
        } catch {
          // Ignore storage errors.
        }

        setProfileSyncedFor(activeClerkUser.id);

        console.log("Clerk user synchronized with Supabase.");
      } catch (error) {
        if (cancelled) return;

        console.error("User synchronization failed:", error);
        setProfileSyncError(error.message || "Failed to synchronize your account.");
      }
    }

    synchronizeProfile();

    return () => {
      cancelled = true;
    };
  }, [
    isLoaded,
    isUserLoaded,
    isSignedIn,
    clerkUserId,
    syncRetry,
  ]);

  // ==============================
  // PERSIST PREFERENCES
  // ==============================

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.preferences,
        JSON.stringify(preferences),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [preferences]);

  // ==============================
  // PERSIST NOTIFICATIONS
  // ==============================

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.notifications,
        JSON.stringify(notifications),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [notifications]);

  // ==============================
  // PERSIST CHATS
  // ==============================

  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.chats,
        JSON.stringify(chats),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [chats]);

  // ==============================
  // USER MANAGEMENT
  // ==============================

  const updateUser = useCallback((patch) => {
    setUser((prev) => ({ ...prev, ...patch }));
  }, []);

  const updatePreferences = useCallback((patch) => {
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      ai: patch.ai
        ? { ...prev.ai, ...patch.ai }
        : prev.ai,
      notifications: patch.notifications
        ? { ...prev.notifications, ...patch.notifications }
        : prev.notifications,
    }));
  }, []);

  const toggleTheme = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      theme: prev.theme === "dark" ? "light" : "dark",
    }));
  }, []);

  // ==============================
  // AUTHENTICATED API TOKEN
  // ==============================

  const getAuthToken = useCallback(async (options = {}) => {
    const fetchToken = getTokenRef.current;
    const cachedToken = options.skipCache ? null : await fetchToken();
    const token =
      cachedToken || (await fetchToken({ skipCache: true }));

    if (!token) {
      throw new Error("Authentication token unavailable.");
    }

    return token;
  }, []);

  // Clear account-scoped data immediately when the Clerk user changes so
  // a previous account's documents/models never linger during sync.
  useEffect(() => {
    if (
      !clerkUserId ||
      !profileSyncedFor ||
      profileSyncedFor === "signed-out" ||
      profileSyncedFor === clerkUserId
    ) {
      return;
    }

    uploadRunRef.current += 1;
    setDocuments([]);
    setUploadTasks([]);
    setDocumentsLoading(true);
    setDocumentsError(null);
    setNotifications([]);
    setAiModels([]);
    setAiModelsLoading(false);
    setAiModelsError(null);
    setUserDefaultAiModel(DEFAULT_AI_MODEL_ID);
    setOllamaAvailable(null);
    setOllamaError(null);
  }, [clerkUserId, profileSyncedFor]);

  // ==============================
  // AI MODELS & PREFERENCES
  // ==============================

  const refreshAiModels = useCallback(async () => {
    if (!isSignedIn || !clerkUserId) {
      setAiModels([]);
      setAiModelsLoading(false);
      setAiModelsError(null);
      setUserDefaultAiModel(DEFAULT_AI_MODEL_ID);
      setOllamaAvailable(null);
      setOllamaError(null);
      return null;
    }

    try {
      setAiModelsLoading(true);
      setAiModelsError(null);

      let token = await getAuthToken();
      const maxAttempts = 3;
      let lastError = null;
      let lastResult = null;

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const result = await fetchAiModels(token);
          const models = Array.isArray(result?.models)
            ? result.models
            : [];

          lastResult = result;

          setAiModels(models);
          setUserDefaultAiModel(
            result?.user_default_model || DEFAULT_AI_MODEL_ID,
          );
          setOllamaAvailable(result?.ollama_available !== false);
          setOllamaError(result?.ollama_error || null);

          // Retry briefly when Ollama was too busy to answer the
          // availability check (or the request failed transiently).
          if (
            result?.ollama_available === false &&
            attempt < maxAttempts - 1
          ) {
            await wait(700 * (attempt + 1));
            continue;
          }

          setAiModelsError(null);
          return result;
        } catch (error) {
          lastError = error;

          if (error?.status === 401) {
            const freshToken = await getTokenRef.current({ skipCache: true }).catch(
              () => null,
            );

            if (freshToken) token = freshToken;
          }

          if (attempt < maxAttempts - 1) {
            await wait(700 * (attempt + 1));
            continue;
          }

          throw error;
        }
      }

      if (lastError) throw lastError;
      return lastResult;
    } catch (error) {
      setAiModelsError(
        error.message || "Unable to load AI models.",
      );
      console.error("Failed to fetch AI models:", error);
      throw error;
    } finally {
      setAiModelsLoading(false);
    }
  }, [isSignedIn, clerkUserId, getAuthToken]);

  const saveDefaultAiModel = useCallback(
    async (modelId) => {
      const token = await getAuthToken();
      const result = await saveAiModelPreference(token, modelId);
      const models = Array.isArray(result?.models)
        ? result.models
        : [];

      if (models.length > 0) {
        setAiModels(models);
      }

      setUserDefaultAiModel(
        result?.user_default_model || modelId,
      );

      if (result?.ollama_available !== undefined) {
        setOllamaAvailable(result.ollama_available !== false);
      }

      setOllamaError(result?.ollama_error || null);
      setAiModelsError(null);

      return result;
    },
    [getAuthToken],
  );

  // ==============================
  // FETCH DOCUMENTS
  // ==============================

  const fetchDocuments = useCallback(async ({ silent = false } = {}) => {
    if (!isSignedIn || !clerkUserId) {
      setDocuments([]);
      setDocumentsLoading(false);
      setDocumentsError(null);
      return [];
    }

    if (!silent) {
      setDocumentsLoading(true);
      setDocumentsError(null);
    }

    try {
      const maxAttempts = 3;
      let lastError = null;
      let token = await getAuthToken();

      for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        try {
          const data = await apiRequest("/documents", {
            token,
          });

          const mappedDocuments = (data.documents || []).map(mapDocument);

          setDocuments(mappedDocuments);
          setDocumentsError(null);
          return mappedDocuments;
        } catch (error) {
          lastError = error;

          if (error?.status === 401) {
            const freshToken = await getTokenRef.current({ skipCache: true }).catch(
              () => null,
            );

            if (freshToken) token = freshToken;
          }

          if (attempt < maxAttempts - 1) {
            await wait(700 * (attempt + 1));
            continue;
          }

          throw error;
        }
      }

      if (lastError) throw lastError;
    } catch (error) {
      if (!silent) {
        setDocumentsError(
          error.message || "Unable to load your documents.",
        );
      }
      console.error("Failed to fetch documents:", error);
      throw error;
    } finally {
      if (!silent) {
        setDocumentsLoading(false);
      }
    }
  }, [isSignedIn, clerkUserId, getAuthToken]);

  // Load documents after the authenticated profile is synchronized.
  // While sync is still pending (profileSyncedFor === null), keep the
  // loading state active so pages do not flash their empty states.
  useEffect(() => {
    if (!profileSyncedFor) return;

    if (profileSyncedFor !== "signed-out") {
      void fetchDocuments().catch(() => {});
      void fetchNotificationsFromBackend().catch(() => {});
    } else {
      setDocuments([]);
      setDocumentsLoading(false);
      setDocumentsError(null);
      setNotifications([]);
    }
  }, [profileSyncedFor, fetchDocuments]);

  // Poll while any uploaded document is still being indexed so progress cards
  // transition to Completed/Failed without requiring a manual refresh.
  const processingDocumentsKey = documents
    .filter((document) => document.status === "Processing")
    .map((document) => document.id)
    .join(",");

  useEffect(() => {
    if (
      !profileSyncedFor ||
      profileSyncedFor === "signed-out" ||
      !processingDocumentsKey
    ) {
      return undefined;
    }

    let cancelled = false;
    let timerId = null;
    let attempts = 0;

    async function pollProcessingDocuments() {
      try {
        await fetchDocuments({ silent: true });
      } catch {
        // Keep polling; transient network errors should not hide progress.
      }

      attempts += 1;

      if (!cancelled && attempts < 240) {
        timerId = window.setTimeout(pollProcessingDocuments, 2500);
      }
    }

    timerId = window.setTimeout(pollProcessingDocuments, 1500);

    return () => {
      cancelled = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    };
  }, [processingDocumentsKey, profileSyncedFor, fetchDocuments]);

  // Load AI model availability and the user's saved default model.
  useEffect(() => {
    if (
      profileSyncedFor &&
      profileSyncedFor !== "signed-out"
    ) {
      void refreshAiModels().catch(() => {});
    } else {
      setAiModels([]);
      setAiModelsLoading(false);
      setAiModelsError(null);
      setUserDefaultAiModel(DEFAULT_AI_MODEL_ID);
      setOllamaAvailable(null);
      setOllamaError(null);
    }
  }, [profileSyncedFor, refreshAiModels]);

  // ==============================
  // UPLOAD DOCUMENTS
  // ==============================

  const uploadDocuments = useCallback(
    async (fileList, options = {}) => {
      const { signal } = options;
      const files = Array.from(fileList ?? []);

      if (files.length === 0) return [];

      const allowedExtensions = [".pdf", ".docx", ".pptx", ".txt", ".md"];
      const startingUserId = clerkUserIdRef.current;
      const runId = ++uploadRunRef.current;

      const isStale = () => {
        if (runId !== uploadRunRef.current) return true;
        if (clerkUserIdRef.current !== startingUserId) return true;
        return false;
      };

      const makeAbortError = () => {
        const error = new Error("Upload cancelled.");
        error.name = "AbortError";
        return error;
      };

      const throwIfAborted = () => {
        if (signal?.aborted || isStale()) {
          throw makeAbortError();
        }
      };

      const tasks = files.map((file, index) => ({
        id: `upload-${Date.now()}-${index}-${Math.random()
          .toString(36)
          .slice(2, 8)}`,
        name: file.name,
        sizeBytes: file.size,
        type: getFileType(file.name),
        status: "queued",
        error: null,
        createdAt: new Date().toISOString(),
      }));

      setUploadTasks((previous) => [
        ...previous.filter((task) => task.status !== "failed"),
        ...tasks,
      ]);

      const updateTask = (taskId, patch) => {
        if (isStale()) return;
        setUploadTasks((previous) =>
          previous.map((task) =>
            task.id === taskId ? { ...task, ...patch } : task,
          ),
        );
      };

      const removeTask = (taskId) => {
        if (isStale()) return;
        setUploadTasks((previous) =>
          previous.filter((task) => task.id !== taskId),
        );
      };

      const uploadedDocuments = [];
      let currentTaskId = null;

      try {
        for (let index = 0; index < files.length; index += 1) {
          const file = files[index];
          const task = tasks[index];
          currentTaskId = task.id;

          throwIfAborted();

          const extension = file.name
            .substring(file.name.lastIndexOf("."))
            .toLowerCase();

          if (!allowedExtensions.includes(extension)) {
            const message = `Unsupported file type: ${file.name}`;
            updateTask(task.id, { status: "failed", error: message });
            throw new Error(message);
          }

          if (file.size > 50 * 1024 * 1024) {
            const message = `${file.name} exceeds the 50 MB limit.`;
            updateTask(task.id, { status: "failed", error: message });
            throw new Error(message);
          }

          updateTask(task.id, { status: "uploading", error: null });

          const formData = new FormData();
          formData.append("file", file);

          const result = await withTokenRefresh(
            getAuthToken,
            (token) =>
              apiRequest("/documents/upload", {
                method: "POST",
                token,
                body: formData,
                signal,
              }),
          );

          throwIfAborted();

          if (!result.success) {
            const message =
              result.message || `Failed to process ${file.name}.`;
            updateTask(task.id, { status: "failed", error: message });
            throw new Error(message);
          }

          uploadedDocuments.push(result.document);
          currentTaskId = null;

          // Fetch immediately so the backend document card (Processing or
          // Completed) replaces the local upload card without a gap.
          await fetchDocuments({ silent: true }).catch(() => {});
          removeTask(task.id);
        }

        await fetchNotificationsRef.current?.().catch(() => {});

        return uploadedDocuments;
      } catch (error) {
        if (isStale()) {
          return uploadedDocuments;
        }

        const isAbort = error?.name === "AbortError";

        if (isAbort) {
          setUploadTasks((previous) =>
            previous.filter((task) => task.status !== "queued"),
          );
          // Remove the active upload task as well; cancellation is not a
          // failed document.
          if (currentTaskId) {
            removeTask(currentTaskId);
          }
        } else if (currentTaskId) {
          updateTask(currentTaskId, {
            status: "failed",
            error: error?.message || "Upload failed.",
          });
          setUploadTasks((previous) =>
            previous.map((task) =>
              task.status === "queued" && task.id !== currentTaskId
                ? { ...task, status: "failed", error: "Upload stopped." }
                : task,
            ),
          );
        }

        await fetchDocuments({ silent: true }).catch(() => {});
        throw error;
      } finally {
        if (!isStale()) {
          setUploadTasks((previous) =>
            previous.filter((task) => task.status !== "queued"),
          );
        }
      }
    },
    [getAuthToken, fetchDocuments],
  );

  // ==============================
  // RENAME DOCUMENT
  // ==============================

  const renameDocument = useCallback(
    async (id, nextName) => {
      const trimmed = nextName.trim();

      if (!trimmed) {
        throw new Error("Filename cannot be empty.");
      }

      const token = await getAuthToken();

      const result = await apiRequest(`/documents/${id}`, {
        method: "PATCH",
        token,
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          filename: trimmed,
        }),
      });

      if (!result.success) {
        throw new Error("Unable to rename document.");
      }

      await fetchDocuments();

      return result;
    },
    [getAuthToken, fetchDocuments],
  );

  // ==============================
  // DELETE DOCUMENT
  // ==============================

  const deleteDocument = useCallback(
    async (id) => {
      const token = await getAuthToken();

      const result = await apiRequest(`/documents/${id}`, {
        method: "DELETE",
        token,
      });

      if (!result.success) {
        throw new Error("Unable to delete document.");
      }

      await fetchDocuments();

      return result;
    },
    [getAuthToken, fetchDocuments],
  );

  // ==============================
  // REINDEX DOCUMENT
  // ==============================

  const reindexDocument = useCallback(
    async (id) => {
      const token = await getAuthToken();

      const result = await apiRequest(
        `/documents/${id}/reindex`,
        {
          method: "POST",
          token,
        },
      );

      if (!result.success) {
        throw new Error("Unable to reindex document.");
      }

      await fetchDocuments();

      return result;
    },
    [getAuthToken, fetchDocuments],
  );

  // Retry uses the same backend reindex operation.
  const retryDocument = reindexDocument;

  // ==============================
  // SIGN OUT
  // ==============================

  const signOut = useCallback(async () => {
    try {
      await clerkSignOut();
    } finally {
      uploadRunRef.current += 1;
      setUser({});
      setDocuments([]);
      setUploadTasks([]);
      setDocumentsLoading(false);
      setDocumentsError(null);
      setProfileSyncedFor(null);

      try {
        window.localStorage.removeItem(STORAGE_KEYS.user);
      } catch {
        // Ignore storage errors.
      }
    }
  }, [clerkSignOut]);

  // ==============================
  // FETCH NOTIFICATIONS
  // ==============================

  const [notificationsLoading, setNotificationsLoading] = useState(false);

  const fetchNotificationsFromBackend = useCallback(async () => {
    if (!isSignedIn || !clerkUserId) {
      setNotifications([]);
      return;
    }

    setNotificationsLoading(true);

    try {
      const token = await getAuthToken();
      const data = await fetchNotifications(token);

      const mapped = (data || []).map((item) => ({
        id: item.id,
        title: item.title,
        description: item.description,
        type: item.type ?? "info",
        read: item.read ?? false,
        link: item.link ?? null,
        time: item.created_at
          ? new Date(item.created_at).toLocaleString(undefined, {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "",
      }));

      setNotifications(mapped);
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
      setNotifications([]);
    } finally {
      setNotificationsLoading(false);
    }
  }, [isSignedIn, clerkUserId, getAuthToken]);

  fetchNotificationsRef.current = fetchNotificationsFromBackend;

  // ==============================
  // NOTIFICATION ACTIONS
  // ==============================

  const markNotificationRead = useCallback(
    async (id) => {
      // Optimistically update local state.
      setNotifications((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, read: true } : item,
        ),
      );

      try {
        const token = await getAuthToken();
        await markNotificationRead(token, id);
      } catch (error) {
        console.error("Failed to mark notification read:", error);
        // Revert optimistic update on failure.
        setNotifications((prev) =>
          prev.map((item) =>
            item.id === id ? { ...item, read: false } : item,
          ),
        );
      }
    },
    [getAuthToken],
  );

  const markAllNotificationsRead = useCallback(async () => {
    // Optimistically update local state.
    setNotifications((prev) =>
      prev.map((item) => ({ ...item, read: true })),
    );

    try {
      const token = await getAuthToken();
      await markAllNotificationsRead(token);
    } catch (error) {
      console.error("Failed to mark all notifications read:", error);
      setNotifications((prev) =>
        prev.map((item) => ({ ...item, read: false })),
      );
    }
  }, [getAuthToken]);

  const clearNotifications = useCallback(async () => {
    setNotifications([]);

    try {
      const token = await getAuthToken();
      await clearAllNotifications(token);
    } catch (error) {
      console.error("Failed to clear notifications:", error);
    }
  }, [getAuthToken]);

  // ==============================
  // RESET WORKSPACE
  // ==============================

  const resetWorkspace = useCallback(() => {
    uploadRunRef.current += 1;
    setUser({});
    setPreferences(DEFAULT_PREFERENCES);
    setDocuments([]);
    setUploadTasks([]);
    setNotifications([]);
    setChats([]);
    setAiModels([]);
    setAiModelsError(null);
    setUserDefaultAiModel(DEFAULT_AI_MODEL_ID);
    setOllamaAvailable(null);
    setOllamaError(null);

    Object.values(STORAGE_KEYS).forEach((key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors.
      }
    });
  }, []);

  // ==============================
  // UNREAD NOTIFICATIONS
  // ==============================

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );

  const dismissUploadTask = useCallback((taskId) => {
    setUploadTasks((previous) =>
      previous.filter((task) => task.id !== taskId),
    );
  }, []);

  const pendingUploadDocuments = useMemo(
    () =>
      uploadTasks.map((task) => ({
        id: task.id,
        name: task.name,
        type: task.type,
        createdAt: task.createdAt,
        date: "Just now",
        status: task.status === "failed" ? "Failed" : "Uploading",
        uploadStage: task.status,
        uploadError: task.error,
        sizeBytes: task.sizeBytes,
        size: formatBytes(task.sizeBytes),
        progress: null,
        isLocalUpload: true,
      })),
    [uploadTasks],
  );

  // ==============================
  // CONTEXT VALUE
  // ==============================

  const value = useMemo(
    () => ({
      user,
      updateUser,
      preferences,
      updatePreferences,
      toggleTheme,
      signOut,
      getAuthToken,

      documents,
      documentsLoading,
      documentsError,
      pendingUploadDocuments,
      uploadDocuments,
      dismissUploadTask,
      fetchDocuments,
      renameDocument,
      deleteDocument,
      retryDocument,
      reindexDocument,

      aiModels,
      aiModelsLoading,
      aiModelsError,
      userDefaultAiModel,
      ollamaAvailable,
      ollamaError,
      refreshAiModels,
      saveDefaultAiModel,

      notifications,
      unreadCount,
      markNotificationRead,
      markAllNotificationsRead,
      clearNotifications,

      chats,
      setChats,
      resetWorkspace,
    }),
    [
      user,
      updateUser,
      preferences,
      updatePreferences,
      toggleTheme,
      signOut,
      getAuthToken,
      documents,
      documentsLoading,
      documentsError,
      pendingUploadDocuments,
      uploadDocuments,
      dismissUploadTask,
      fetchDocuments,
      renameDocument,
      deleteDocument,
      retryDocument,
      reindexDocument,
      aiModels,
      aiModelsLoading,
      aiModelsError,
      userDefaultAiModel,
      ollamaAvailable,
      ollamaError,
      refreshAiModels,
      saveDefaultAiModel,
      notifications,
      unreadCount,
      markNotificationRead,
      markAllNotificationsRead,
      clearNotifications,
      chats,
      resetWorkspace,
    ],
  );

  // ==============================
  // WORKSPACE READINESS
  // ==============================

  const isWorkspaceReady =
    isLoaded &&
    isUserLoaded &&
    (isSignedIn
      ? Boolean(
          clerkUser &&
          profileSyncedFor === clerkUser.id,
        )
      : profileSyncedFor === "signed-out");

  if (isSignedIn && profileSyncError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-surface p-6">
        <div className="flex max-w-md flex-col items-center gap-4 rounded-lg border border-light-outline-variant bg-light-surface-container-lowest p-8 text-center shadow-lg">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-error-container/40 text-light-error">
            <span className="material-symbols-outlined text-2xl" aria-hidden="true">
              sync_problem
            </span>
          </div>

          <h2 className="font-headline text-xl font-semibold text-light-on-surface">
            Account synchronization failed
          </h2>

          <p className="font-body text-sm text-light-on-surface-variant">
            {profileSyncError}
          </p>

          <button
            type="button"
            onClick={() => {
              setProfileSyncError("");
              setProfileSyncedFor(null);
              setSyncRetry((prev) => prev + 1);
            }}
            className="inline-flex items-center gap-2 rounded-md bg-light-primary px-5 py-2.5 font-label text-sm font-semibold text-light-on-primary transition-colors hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-base" aria-hidden="true">
              refresh
            </span>
            Retry Sync
          </button>
        </div>
      </div>
    );
  }

  if (!isWorkspaceReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-surface">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-light-outline-variant border-t-light-primary" />

          <p className="font-body text-sm text-light-on-surface-variant">
            Preparing your workspace...
          </p>
        </div>
      </div>
    );
  }

  return (
    <WorkspaceContext.Provider value={value}>
      {children}
    </WorkspaceContext.Provider>
  );
}