
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import { apiRequest } from "../services/api";
import { formatDocumentDate } from "../data/documents";
import { WorkspaceContext } from "./workspaceContext";

const STORAGE_KEYS = {
  user: "intellidocs_user",
  preferences: "intellidocs_preferences",
  documents: "intellidocs_documents",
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

function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "240 KB";

  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileType(fileName) {
  const ext = fileName.split(".").pop()?.toUpperCase();

  if (ext === "PDF" || ext === "DOCX" || ext === "TXT" || ext === "MD") {
    return ext;
  }

  return "PDF";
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
      ai: { ...DEFAULT_PREFERENCES.ai, ...(saved?.ai ?? {}) },
      notifications: {
        ...DEFAULT_PREFERENCES.notifications,
        ...(saved?.notifications ?? {}),
      },
    };
  });

  const [documents, setDocuments] = useState(() =>
    readStorage(STORAGE_KEYS.documents, []),
  );

  const [documentsLoading, setDocumentsLoading] = useState(false);
  const [documentsError, setDocumentsError] = useState(null);

  const [notifications, setNotifications] = useState(() =>
    readStorage(STORAGE_KEYS.notifications, INITIAL_NOTIFICATIONS),
  );

  const [chats, setChats] = useState(() =>
    readStorage(STORAGE_KEYS.chats, INITIAL_CHATS),
  );

  const timersRef = useRef([]);

  const {
  isSignedIn,
  isLoaded,
  getToken,
  signOut: clerkSignOut,
} = useAuth();

  const { user: clerkUser, isLoaded: isUserLoaded } = useUser();

  // Tracks whether the current Clerk profile has synchronized.
  const [profileSyncedFor, setProfileSyncedFor] = useState(null);
const [profileSyncError, setProfileSyncError] = useState("");
const [syncRetry, setSyncRetry] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle(
      "dark",
      preferences.theme === "dark",
    );
  }, [preferences.theme]);

  // Synchronize the authenticated Clerk profile with workspace user data.
  
useEffect(() => {
  if (!isLoaded || !isUserLoaded) return;

  let cancelled = false;

  if (!isSignedIn || !clerkUser) {
    setUser({});
    setDocuments([]);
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

      // Get authenticated Clerk session token.
      const token = await getToken();

      if (!token) {
        throw new Error("Unable to obtain Clerk authentication token.");
      }

      // Synchronize user with FastAPI and Supabase.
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
          result.detail || "Failed to synchronize your account."
        );
      }

      // Build workspace profile after successful synchronization.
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
          JSON.stringify(nextUser)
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

  // Persist preferences.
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

  // Persist documents.
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEYS.documents,
        JSON.stringify(documents),
      );
    } catch {
      // Ignore storage errors.
    }
  }, [documents]);

  // Persist notifications.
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

  // Persist chats.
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

  useEffect(
    () => () => {
      timersRef.current.forEach((timerId) =>
        window.clearTimeout(timerId),
      );
    },
    [],
  );

  const updateUser = useCallback((patch) => {
    setUser((prev) => ({ ...prev, ...patch }));
  }, []);

  const updatePreferences = useCallback((patch) => {
    setPreferences((prev) => ({
      ...prev,
      ...patch,
      ai: patch.ai ? { ...prev.ai, ...patch.ai } : prev.ai,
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

  const signOut = useCallback(async () => {
    try {
      await clerkSignOut();
    } finally {
      setUser({});
      setDocuments([]);
      setDocumentsError(null);
      setProfileSyncedFor(null);

      try {
        window.localStorage.removeItem(STORAGE_KEYS.user);
      } catch {
        // Ignore storage errors.
      }
    }
  }, [clerkSignOut]);

  const fetchDocuments = useCallback(async () => {
    if (!isSignedIn || !clerkUser) return;

    try {
      setDocumentsLoading(true);
      setDocumentsError(null);

      const token = await getToken();
      if (!token) {
        throw new Error("Unable to obtain authentication token.");
      }

      const data = await apiRequest("/dashboard/stats", { token });

      const recentDocuments = data.recent_documents || [];

      const mappedDocuments = recentDocuments.map((doc) => ({
        id: doc.id,
        name: doc.filename,
        type: doc.file_type,
        createdAt: doc.created_at,
        date: formatDocumentDate(doc.created_at),
        status: doc.status ?? "Completed",
        size: doc.size ?? "—",
      }));

      setDocuments(mappedDocuments);
    } catch (error) {
      setDocumentsError(error.message);
      console.error("Failed to fetch documents:", error);
    } finally {
      setDocumentsLoading(false);
    }
  }, [isSignedIn, clerkUser, getToken]);

  // Load documents for the authenticated user from the backend.
  // Clears documents when the Clerk user changes to preserve account isolation.
  useEffect(() => {
    if (profileSyncedFor && profileSyncedFor !== "signed-out") {
      setDocuments([]);
      void fetchDocuments();
    } else if (profileSyncedFor === "signed-out" || profileSyncedFor === null) {
      setDocuments([]);
      setDocumentsError(null);
    }
  }, [profileSyncedFor, fetchDocuments]);

  const uploadDocuments = useCallback(
    (fileList) => {
      const files = Array.from(fileList ?? []);
      if (files.length === 0) return [];

      const created = files.map((file, idx) => {
        const slug = file.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/(^-|-$)/g, "");

        return {
          id: `${slug || "document"}-${Date.now()}-${idx}`,
          name: file.name,
          type: getFileType(file.name),
          size: formatFileSize(file.size),
          date: "Just now",
          status: "Uploading",
          progress: 25,
        };
      });

      setDocuments((prev) => [...created, ...prev]);

      return created;
    },
    [],
  );

  const renameDocument = useCallback((id, nextName) => {
    const trimmed = nextName.trim();
    if (!trimmed) return;

    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === id ? { ...doc, name: trimmed } : doc,
      ),
    );
  }, []);

  const deleteDocument = useCallback((id) => {
    setDocuments((prev) => prev.filter((doc) => doc.id !== id));
  }, []);

  const retryDocument = useCallback(
    (id) => {
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? { ...doc, status: "Processing", progress: 20 }
            : doc,
        ),
      );
    },
    [],
  );

  const reindexDocument = useCallback(
    (id) => {
      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? { ...doc, status: "Processing", progress: 30 }
            : doc,
        ),
      );
    },
    [],
  );

  const markNotificationRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, read: true } : item,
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

  const resetWorkspace = useCallback(() => {
    setUser({});
    setPreferences(DEFAULT_PREFERENCES);
    setDocuments([]);
    setNotifications([]);
    setChats([]);

    Object.values(STORAGE_KEYS).forEach((key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        // Ignore storage errors.
      }
    });
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  );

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
      notifications,
      unreadCount,
      markNotificationRead,
      markAllNotificationsRead,
      clearNotifications,
      chats,
      resetWorkspace,
    ],
  );

  // Wait for Clerk and the matching workspace profile before rendering.
  const isWorkspaceReady =
    isLoaded &&
    isUserLoaded &&
    (isSignedIn
      ? Boolean(clerkUser && profileSyncedFor === clerkUser.id)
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
