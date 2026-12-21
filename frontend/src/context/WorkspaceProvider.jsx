
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth, useUser } from "@clerk/react";
import { DOCUMENTS } from "../data/documents";
import { USER } from "../data/user";
import { WorkspaceContext } from "./workspaceContext";

const STORAGE_KEYS = {
  user: "intellidocs_user",
  preferences: "intellidocs_preferences",
  documents: "intellidocs_documents",
  notifications: "intellidocs_notifications",
  chats: "intellidocs_chats",
};

const DEFAULT_USER = {
  ...USER,
  role: "AI Research Lead",
};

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

const INITIAL_NOTIFICATIONS = [
  {
    id: "notif-1",
    title: "Document indexed successfully",
    description:
      "Enterprise_RAG_Architecture_v2.pdf is ready for Q&A and summarization.",
    time: "12m ago",
    read: false,
    link: "/workspace/enterprise-rag-architecture",
    type: "success",
  },
  {
    id: "notif-2",
    title: "OCR failed on legacy archive",
    description:
      "Scanned_Legacy_Archive_1998.pdf needs a retry from My Documents.",
    time: "2h ago",
    read: false,
    link: "/documents",
    type: "error",
  },
  {
    id: "notif-3",
    title: "Embedding pipeline at 68%",
    description:
      "API_Security_Compliance_2026.pdf is currently being chunked.",
    time: "3h ago",
    read: false,
    link: "/documents",
    type: "info",
  },
];

const INITIAL_CHATS = [
  {
    id: "rag-chunking",
    title: "RAG Chunking & Embeddings",
    documentId: "enterprise-rag-architecture",
    meta: "Enterprise_RAG_Architecture_v2.pdf · Today",
    messages: [
      {
        id: "user-1",
        role: "user",
        text: "Explain the main concepts in Section 2 and how pgvector is used.",
      },
      {
        id: "assistant-1",
        role: "assistant",
        text: "Section 2 outlines a two-stage RAG pipeline: first, documents are split into semantic chunks with a 15% overlap and embedded into dense vectors stored in Supabase PostgreSQL via pgvector. Second, supervised fine-tuning on query-passage pairs aligns the bi-encoder in cosine space, raising Recall@5 to 92.6%.",
        sources: [
          {
            icon: "menu_book",
            label: "Source: Page 4, Section 2.1",
            to: "/workspace/enterprise-rag-architecture",
          },
          {
            icon: "table_chart",
            label: "Source: Page 4, Table 2.1",
            to: "/workspace/enterprise-rag-architecture",
          },
        ],
      },
    ],
  },
  {
    id: "q4-pain-points",
    title: "Q4 Customer Pain Points",
    documentId: "q4-customer-research",
    meta: "Q4_Customer_Research_Synthesis.docx · Dec 11",
    messages: [
      {
        id: "user-q4-1",
        role: "user",
        text: "What were the top three friction points reported by enterprise teams?",
      },
      {
        id: "assistant-q4-1",
        role: "assistant",
        text: "Across 34 customer interviews, teams highlighted: (1) slow manual search across compliance PDFs, (2) lack of verifiable page-level citations in generic chatbots, and (3) inconsistent onboarding docs across engineering squads.",
        sources: [
          {
            icon: "article",
            label: "Source: Q4_Customer_Research_Synthesis.docx",
            to: "/workspace/q4-customer-research",
          },
        ],
      },
    ],
  },
  {
    id: "clinical-methodology",
    title: "Clinical Trial Methodology",
    documentId: "clinical-trial-summary",
    meta: "Clinical_Trial_Summary_Notes.txt · Dec 08",
    messages: [
      {
        id: "user-clin-1",
        role: "user",
        text: "Summarize the cohort inclusion criteria and primary endpoints.",
      },
      {
        id: "assistant-clin-1",
        role: "assistant",
        text: "The Phase II trial enrolled 240 adult participants randomized 1:1 across 12 weeks, measuring primary biomarker stabilization at week 8 alongside secondary safety and adherence metrics.",
        sources: [
          {
            icon: "notes",
            label: "Source: Clinical_Trial_Summary_Notes.txt",
            to: "/workspace/clinical-trial-summary",
          },
        ],
      },
    ],
  },
  {
    id: "onboarding-checklist",
    title: "Engineering Onboarding Checklist",
    documentId: "onboarding-knowledge-base",
    meta: "Onboarding_Knowledge_Base.md · Dec 05",
    messages: [
      {
        id: "user-onb-1",
        role: "user",
        text: "What environment variables are required for local development?",
      },
      {
        id: "assistant-onb-1",
        role: "assistant",
        text: "Local setup requires configuring VITE_API_URL for the React frontend, plus Supabase auth keys and Gemini API credentials in the FastAPI backend service.",
        sources: [
          {
            icon: "markdown",
            label: "Source: Onboarding_Knowledge_Base.md",
            to: "/workspace/onboarding-knowledge-base",
          },
        ],
      },
    ],
  },
];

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
    readStorage(STORAGE_KEYS.documents, DOCUMENTS),
  );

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

  const scheduleTimer = useCallback((fn, delayMs) => {
    const id = window.setTimeout(fn, delayMs);
    timersRef.current.push(id);
    return id;
  }, []);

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
      setProfileSyncedFor(null);

      try {
        window.localStorage.removeItem(STORAGE_KEYS.user);
      } catch {
        // Ignore storage errors.
      }
    }
  }, [clerkSignOut]);

  const simulateProcessing = useCallback(
    (docId, docName, startStatus = "Processing") => {
      if (startStatus === "Uploading") {
        scheduleTimer(() => {
          setDocuments((prev) =>
            prev.map((doc) =>
              doc.id === docId
                ? { ...doc, status: "Processing", progress: 45 }
                : doc,
            ),
          );
        }, 900);
      }

      scheduleTimer(() => {
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.id === docId
              ? { ...doc, status: "Processing", progress: 85 }
              : doc,
          ),
        );
      }, 1700);

      scheduleTimer(() => {
        setDocuments((prev) =>
          prev.map((doc) =>
            doc.id === docId
              ? {
                  ...doc,
                  status: "Completed",
                  progress: null,
                  date: "Just now",
                }
              : doc,
          ),
        );

        setNotifications((prev) => [
          {
            id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: "Document indexed successfully",
            description: `${docName} is ready for Q&A, summaries, and MCQs.`,
            time: "Just now",
            read: false,
            link: `/workspace/${docId}`,
            type: "success",
          },
          ...prev,
        ]);
      }, 2600);
    },
    [scheduleTimer],
  );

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

      created.forEach((doc) =>
        simulateProcessing(doc.id, doc.name, "Uploading"),
      );

      return created;
    },
    [simulateProcessing],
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
      const target = documents.find((doc) => doc.id === id);
      if (!target) return;

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? { ...doc, status: "Processing", progress: 20 }
            : doc,
        ),
      );

      simulateProcessing(id, target.name, "Processing");
    },
    [documents, simulateProcessing],
  );

  const reindexDocument = useCallback(
    (id) => {
      const target = documents.find((doc) => doc.id === id);
      if (!target) return;

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === id
            ? { ...doc, status: "Processing", progress: 30 }
            : doc,
        ),
      );

      simulateProcessing(id, target.name, "Processing");
    },
    [documents, simulateProcessing],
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
    setUser(DEFAULT_USER);
    setPreferences(DEFAULT_PREFERENCES);
    setDocuments(DOCUMENTS);
    setNotifications(INITIAL_NOTIFICATIONS);
    setChats(INITIAL_CHATS);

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
      uploadDocuments,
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
      uploadDocuments,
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
