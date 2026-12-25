import { useCallback, useEffect, useMemo, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import { apiRequest } from "../services/api";
import {
  DEFAULT_AI_MODEL_ID,
  fetchAiModels,
  saveAiModelPreference,
} from "../services/models";
import { formatDocumentDate } from "../data/documents";
import { WorkspaceContext } from "./workspaceContext";

const STORAGE_KEYS = {
  user: "intellidocs_user",
  preferences: "intellidocs_preferences",
  notifications: "intellidocs_notifications",
  chats: "intellidocs_chats",
};

const DEFAULT_USER = {};

const DEFAULT_PREFERENCES = {
  theme: "light",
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
    size: "—",
    progress: doc.status === "processing" ? 50 : 100,
  };
}

export function WorkspaceProvider({ children }) {
  const [user, setUser] = useState(() =>
    readStorage(STORAGE_KEYS.user, DEFAULT_USER),
  );

  const [preferences, setPreferences] = useState(() => {
    const saved = readStorage(STORAGE_KEYS.preferences, {});

    return {
      ...DEFAULT_PREFERENCES,
      ...saved,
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

    if (!isSignedIn || !clerkUser) {
      setUser({});
      setDocuments([]);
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

    async function synchronizeProfile() {
      try {
        setProfileSyncError("");

        const token = await getToken();

        if (!token) {
          throw new Error(
            "Unable to obtain Clerk authentication token.",
          );
        }

        const API_URL = (
          import.meta.env.VITE_API_URL || "http://localhost:8000"
        ).replace(/\/+$/, "");

        const response = await fetch(`${API_URL}/auth/sync`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (!response.ok) {
          const result = await response.json().catch(() => ({}));

          throw new Error(
            result.detail || "Failed to synchronize your account.",
          );
        }

        const primaryEmail =
          clerkUser.primaryEmailAddress?.emailAddress ??
          clerkUser.emailAddresses?.[0]?.emailAddress ??
          "";

        const fullName =
          clerkUser.fullName ||
          [clerkUser.firstName, clerkUser.lastName]
            .filter(Boolean)
            .join(" ") ||
          primaryEmail.split("@")[0] ||
          "User";

        const nextUser = {
          id: clerkUser.id,
          name: fullName,
          email: primaryEmail,
          avatar: clerkUser.imageUrl || "",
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

        setProfileSyncedFor(clerkUser.id);

        console.log("Clerk user synchronized with Supabase.");
      } catch (error) {
        if (cancelled) return;

        console.error("User synchronization failed:", error);
        setProfileSyncError(error.message);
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
    clerkUser,
    getToken,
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

  const getAuthToken = useCallback(async () => {
    const token = await getToken();

    if (!token) {
      throw new Error("Authentication token unavailable.");
    }

    return token;
  }, [getToken]);

  // ==============================
  // AI MODELS & PREFERENCES
  // ==============================

  const refreshAiModels = useCallback(async () => {
    if (!isSignedIn || !clerkUser) {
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

      const token = await getAuthToken();
      const result = await fetchAiModels(token);
      const models = Array.isArray(result?.models)
        ? result.models
        : [];

      setAiModels(models);
      setUserDefaultAiModel(
        result?.user_default_model || DEFAULT_AI_MODEL_ID,
      );
      setOllamaAvailable(result?.ollama_available !== false);
      setOllamaError(result?.ollama_error || null);

      return result;
    } catch (error) {
      setAiModelsError(
        error.message || "Unable to load AI models.",
      );
      console.error("Failed to fetch AI models:", error);
      throw error;
    } finally {
      setAiModelsLoading(false);
    }
  }, [isSignedIn, clerkUser, getAuthToken]);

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

  const fetchDocuments = useCallback(async () => {
    if (!isSignedIn || !clerkUser) {
      setDocuments([]);
      setDocumentsLoading(false);
      return;
    }

    try {
      setDocumentsLoading(true);
      setDocumentsError(null);

      const token = await getAuthToken();

      const data = await apiRequest("/documents", {
        token,
      });

      const mappedDocuments = (data.documents || []).map(mapDocument);

      setDocuments(mappedDocuments);

      return mappedDocuments;
    } catch (error) {
      setDocumentsError(error.message);
      console.error("Failed to fetch documents:", error);
      throw error;
    } finally {
      setDocumentsLoading(false);
    }
  }, [isSignedIn, clerkUser, getAuthToken]);

  // Load documents after the authenticated profile is synchronized.
  useEffect(() => {
    if (
      profileSyncedFor &&
      profileSyncedFor !== "signed-out"
    ) {
      setDocuments([]);
      void fetchDocuments().catch(() => {});
    } else {
      setDocuments([]);
      setDocumentsLoading(false);
      setDocumentsError(null);
    }
  }, [profileSyncedFor, fetchDocuments]);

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
      const uploadedDocuments = [];

      const throwIfAborted = () => {
        if (signal?.aborted) {
          const error = new Error("Upload cancelled.");
          error.name = "AbortError";
          throw error;
        }
      };

      const token = await getAuthToken();

      try {
        for (const file of files) {
          throwIfAborted();

          const extension = file.name
            .substring(file.name.lastIndexOf("."))
            .toLowerCase();

          if (!allowedExtensions.includes(extension)) {
            throw new Error(`Unsupported file type: ${file.name}`);
          }

          if (file.size > 50 * 1024 * 1024) {
            throw new Error(`${file.name} exceeds the 50 MB limit.`);
          }

          const formData = new FormData();
          formData.append("file", file);

          const result = await apiRequest("/documents/upload", {
            method: "POST",
            token,
            body: formData,
            signal,
          });

          if (!result.success) {
            throw new Error(
              result.message || `Failed to process ${file.name}.`,
            );
          }

          uploadedDocuments.push(result.document);
        }
      } catch (error) {
        if (uploadedDocuments.length > 0) {
          await fetchDocuments().catch(() => {});
        }
        throw error;
      }

      await fetchDocuments();

      return uploadedDocuments;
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
      setUser({});
      setDocuments([]);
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
  // NOTIFICATIONS
  // ==============================

  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, read: true }
          : item,
      ),
    );
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    setNotifications((prev) =>
      prev.map((item) => ({ ...item, read: true })),
    );
  }, []);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  // ==============================
  // RESET WORKSPACE
  // ==============================

  const resetWorkspace = useCallback(() => {
    setUser({});
    setPreferences(DEFAULT_PREFERENCES);
    setDocuments([]);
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

      documents,
      documentsLoading,
      documentsError,
      uploadDocuments,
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
      documents,
      documentsLoading,
      documentsError,
      uploadDocuments,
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
      <div className="flex min-h-screen items-center justify-center bg-light-surface">
        <div className="flex max-w-md flex-col items-center gap-4 p-6 text-center">
          <h2 className="text-xl font-semibold text-light-on-surface">
            Account synchronization failed
          </h2>

          <p className="text-sm text-light-on-surface-variant">
            {profileSyncError}
          </p>

          <button
            onClick={() => {
              setProfileSyncError("");
              setProfileSyncedFor(null);
              setSyncRetry((prev) => prev + 1);
            }}
            className="rounded-lg bg-light-primary px-5 py-2 text-white"
          >
            Retry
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