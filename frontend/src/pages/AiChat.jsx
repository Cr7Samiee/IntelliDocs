import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "@clerk/react";
import AppLayout from "../components/AppLayout";
import MarkdownMessage from "../components/MarkdownMessage";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";

import { withTokenRefresh } from "../services/api";
import {
  fetchConversations,
  fetchConversation,
  updateConversation,
  deleteConversation,
} from "../services/chat";
import {
  cancelChatTask,
  cancelChatTasksForConversation,
  clearChatTaskFailure,
  getChatTaskSnapshot,
  runChatTask,
  subscribeChatTask,
} from "../services/chatTask";
import { DEFAULT_AI_MODEL_ID } from "../services/models";

const handledCompletionIds = new Set();

const suggestionClass =
  "rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-sm py-gutter-xs text-light-on-surface-variant transition-colors duration-state-change hover:text-light-primary";

function mapMessage(message) {
  return {
    id: message.id,
    role: message.role,
    text: message.content,
    sources: message.sources || [],
    model: message.model || null,
  };
}

function getModelDisplayName(modelId, models) {
  if (!modelId) return "";

  return (
    models.find((model) => model.id === modelId)?.display_name ||
    modelId
  );
}

function mapConversation(conversation) {
  return {
    id: conversation.id,
    title: conversation.title,
    pinned: conversation.pinned,
    meta: new Date(conversation.updated_at).toLocaleString(),
    messages: [],
  };
}

export default function AiChat() {
  const showToast = useToast();
  const { getToken } = useAuth();
  const [searchParams] = useSearchParams();

  const {
    documents,
    preferences,
    aiModels,
    aiModelsLoading,
    aiModelsError,
    userDefaultAiModel,
    ollamaAvailable,
    ollamaError,
    refreshAiModels,
  } = useWorkspace();

  const indexedDocs = documents.filter(
    (doc) => doc.status === "Completed",
  );

  const requestedDocId = searchParams.get("doc");

  const initialDocContext =
    indexedDocs.find((doc) => doc.id === requestedDocId)?.id ??
    indexedDocs[0]?.id ??
    "all";

  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const recognitionRef = useRef(null);
  const speechBaseTextRef = useRef("");
  const handledFailureRef = useRef(new Set());
  const handledCanceledRef = useRef(new Set());
  const seenCreatedConversationsRef = useRef(new Set());
  const modelInitializedRef = useRef(false);

  const [search, setSearch] = useState("");
  const [chats, setChats] = useState([]);
  const [selectedChatId, setSelectedChatId] = useState(null);
  const [documentContext, setDocumentContext] =
    useState(initialDocContext);

  // Keep the chat document context aligned with the ?doc= link once
  // documents finish loading or the query parameter changes.
  useEffect(() => {
    if (!requestedDocId) return;

    const requestedDoc = documents.find(
      (doc) =>
        doc.id === requestedDocId &&
        doc.status === "Completed",
    );

    if (requestedDoc) {
      setDocumentContext(requestedDoc.id);
    }
  }, [requestedDocId, documents]);
  const [input, setInput] = useState("");
  const [selectedModel, setSelectedModel] = useState(
    DEFAULT_AI_MODEL_ID,
  );

  const [loading, setLoading] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [renamingChatId, setRenamingChatId] = useState(null);
  const [renameValue, setRenameValue] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [speakingMessageId, setSpeakingMessageId] = useState(null);
  const [speechPaused, setSpeechPaused] = useState(false);

  const taskSnapshot = useSyncExternalStore(
    subscribeChatTask,
    getChatTaskSnapshot,
    getChatTaskSnapshot,
  );
  const activeTasks = taskSnapshot.activeTasks || [];
  const currentTask = selectedChatId
    ? activeTasks.find(
        (task) => task.conversationId === selectedChatId,
      ) || null
    : activeTasks.find((task) => !task.conversationId) || null;
  const failedAttempt =
    taskSnapshot.failures.find((failure) =>
      selectedChatId
        ? failure.conversationId === selectedChatId
        : !failure.conversationId,
    ) || null;
  const sending = Boolean(currentTask);

  const selectedChat =
    chats.find((chat) => chat.id === selectedChatId) ?? null;

  const messages = selectedChat?.messages ?? [];

  const selectedModelInfo = aiModels.find(
    (model) => model.id === selectedModel,
  );
  const selectedModelAvailable = Boolean(
    selectedModelInfo?.installed,
  );

  // Synchronize the selector with the user's saved default model,
  // falling back to an installed model if the saved one is unavailable.
  useEffect(() => {
    if (!aiModels || aiModels.length === 0) return;

    const installedModels = aiModels.filter(
      (model) => model.installed,
    );
    const preferredModel = aiModels.find(
      (model) => model.id === userDefaultAiModel && model.installed,
    );
    const fallbackModel =
      preferredModel ||
      aiModels.find(
        (model) =>
          model.id === DEFAULT_AI_MODEL_ID && model.installed,
      ) ||
      installedModels[0] ||
      null;

    if (!modelInitializedRef.current) {
      modelInitializedRef.current = true;

      if (fallbackModel) {
        setSelectedModel(fallbackModel.id);
      }

      return;
    }

    setSelectedModel((current) => {
      const currentInfo = aiModels.find(
        (model) => model.id === current,
      );

      if (currentInfo?.installed) return current;

      return fallbackModel ? fallbackModel.id : current;
    });
  }, [aiModels, userDefaultAiModel]);

  // Clean up voice recognition and speech synthesis on unmount.
  useEffect(
    () => () => {
      const recognition = recognitionRef.current;
      if (recognition) {
        recognition.onresult = null;
        recognition.onerror = null;
        recognition.onend = null;
        recognition.abort?.();
        recognitionRef.current = null;
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    },
    [],
  );

  // ==========================================
  // LOAD CONVERSATIONS
  // ==========================================

  async function loadConversations(selectFirst = true) {
    try {
      const result = await withTokenRefresh(getToken, (token) =>
        fetchConversations(token),
      );

      const conversations = (result.conversations || []).map(
        mapConversation,
      );

      setChats((prev) => {
        const prevById = new Map(prev.map((chat) => [chat.id, chat]));
        const incomingIds = new Set(
          conversations.map((conversation) => conversation.id),
        );
        const merged = conversations.map((conversation) => {
          const existing = prevById.get(conversation.id);
          if (!existing) return conversation;

          return {
            ...conversation,
            messages:
              existing.messages?.length > 0
                ? existing.messages
                : conversation.messages,
          };
        });
        const pendingLocal = prev.filter(
          (chat) => !incomingIds.has(chat.id),
        );

        return [...pendingLocal, ...merged];
      });

      if (selectFirst && !requestedDocId) {
        const currentSnapshot = getChatTaskSnapshot();
        const preferredConversationId =
          currentSnapshot.activeTasks?.find(
            (task) => task.conversationId,
          )?.conversationId ||
          currentSnapshot.completions
            ?.slice()
            .reverse()
            .find((completion) => completion.conversationId)
            ?.conversationId;
        const preferredConversation = conversations.find(
          (conversation) =>
            conversation.id === preferredConversationId,
        );

        setSelectedChatId((current) => {
          if (
            current &&
            conversations.some(
              (conversation) => conversation.id === current,
            )
          ) {
            return current;
          }

          return (
            preferredConversation?.id ??
            conversations[0]?.id ??
            null
          );
        });
      }

      return conversations;
    } catch (error) {
      console.error("Failed to load conversations:", error);
      showToast("Unable to load conversations.");
      return [];
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadConversations();
  }, []);

  // Keep conversations created by background AI tasks visible.
  useEffect(() => {
    const createdConversations = activeTasks
      .map((task) => task.createdConversation)
      .filter((conversation) => conversation?.id);

    if (createdConversations.length === 0) return;

    const newlyCreated = createdConversations.filter(
      (conversation) =>
        !seenCreatedConversationsRef.current.has(conversation.id),
    );

    newlyCreated.forEach((conversation) =>
      seenCreatedConversationsRef.current.add(conversation.id),
    );

    setChats((prev) => {
      const missing = createdConversations.filter(
        (conversation) =>
          !prev.some((chat) => chat.id === conversation.id),
      );

      if (missing.length === 0) return prev;

      return [
        ...missing.map(mapConversation),
        ...prev,
      ];
    });

    if (newlyCreated.length > 0 && !requestedDocId) {
      setSelectedChatId((current) => {
        if (current) return current;

        const latest = newlyCreated[newlyCreated.length - 1];

        return latest?.id ?? current;
      });
    }
  }, [activeTasks, requestedDocId]);

  // Apply responses that finished while the user was here or on another page.
  useEffect(() => {
    const freshCompletions = (taskSnapshot.completions || []).filter(
      (completion) => !handledCompletionIds.has(completion.taskId),
    );

    if (freshCompletions.length === 0) return;

    freshCompletions.forEach((completion) => {
      handledCompletionIds.add(completion.taskId);

      if (
        !completion.result?.user_message ||
        !completion.result?.assistant_message
      ) {
        return;
      }

      const userMessage = mapMessage(completion.result.user_message);
      const assistantMessage = mapMessage(
        completion.result.assistant_message,
      );

      setChats((prev) => {
        let updatedChat = null;

        const remainingChats = prev.filter((chat) => {
          if (chat.id !== completion.conversationId) return true;

          const existingIds = new Set(
            (chat.messages || []).map((message) => message.id),
          );
          const incomingMessages = [
            userMessage,
            assistantMessage,
          ].filter((message) => !existingIds.has(message.id));

          updatedChat = {
            ...chat,
            title:
              chat.title === "New Conversation"
                ? completion.question.slice(0, 36)
                : chat.title,
            meta: "Just now",
            messages: [...(chat.messages || []), ...incomingMessages],
          };

          return false;
        });

        if (updatedChat) {
          return [updatedChat, ...remainingChats];
        }

        const baseConversation = completion.createdConversation
          ? mapConversation(completion.createdConversation)
          : {
              id: completion.conversationId,
              title:
                completion.question.length > 36
                  ? `${completion.question.slice(0, 36)}...`
                  : completion.question,
              pinned: false,
              meta: "Just now",
              messages: [],
            };

        return [
          {
            ...baseConversation,
            messages: [userMessage, assistantMessage],
          },
          ...remainingChats,
        ];
      });

      setSelectedChatId((current) =>
        current ?? completion.conversationId,
      );
    });

    showToast(
      freshCompletions.length > 1
        ? `${freshCompletions.length} AI responses generated successfully.`
        : "AI response generated successfully.",
    );
  }, [taskSnapshot.completions]);

  // Restore failed questions and show their errors once.
  useEffect(() => {
    const freshFailures = (taskSnapshot.failures || []).filter(
      (failure) =>
        !handledFailureRef.current.has(failure.taskId),
    );

    if (freshFailures.length === 0) return;

    freshFailures.forEach((failure) => {
      handledFailureRef.current.add(failure.taskId);
    });

    const latestFailure = freshFailures[freshFailures.length - 1];

    setInput(latestFailure.question || "");

    setSelectedChatId((current) =>
      current ?? latestFailure.conversationId,
    );

    freshFailures.forEach((failure) => {
      showToast(failure.message || "Unable to generate AI response.");
    });
  }, [taskSnapshot.failures]);

  // Remove empty conversations and pending prompts when a response is cancelled.
  useEffect(() => {
    const freshCancellations = (taskSnapshot.canceled || []).filter(
      (cancellation) =>
        !handledCanceledRef.current.has(cancellation.taskId),
    );

    if (freshCancellations.length === 0) return;

    freshCancellations.forEach((cancellation) => {
      handledCanceledRef.current.add(cancellation.taskId);

      if (cancellation.createdConversationId) {
        setChats((prev) =>
          prev.filter(
            (chat) =>
              chat.id !== cancellation.createdConversationId,
          ),
        );

        setSelectedChatId((current) =>
          current === cancellation.createdConversationId
            ? null
            : current,
        );
      }
    });

    showToast(
      freshCancellations.length > 1
        ? `${freshCancellations.length} prompts cancelled.`
        : "Prompt cancelled.",
    );
  }, [taskSnapshot.canceled]);

  // ==========================================
  // LOAD SELECTED CONVERSATION MESSAGES
  // ==========================================

  useEffect(() => {
    if (!selectedChatId) return;

    let cancelled = false;

    async function loadMessages() {
      try {
        setLoadingMessages(true);

        const result = await withTokenRefresh(getToken, (token) =>
          fetchConversation(token, selectedChatId),
        );

        if (cancelled) return;

        const loadedMessages = (result.messages || []).map(
          mapMessage,
        );

        setChats((prev) =>
          prev.map((chat) => {
            if (chat.id !== selectedChatId) return chat;

            const loadedIds = new Set(
              loadedMessages.map((message) => message.id),
            );
            const extraMessages = (chat.messages || []).filter(
              (message) => !loadedIds.has(message.id),
            );

            return {
              ...chat,
              title: result.conversation.title,
              pinned: result.conversation.pinned,
              messages: [...loadedMessages, ...extraMessages],
            };
          }),
        );
      } catch (error) {
        if (!cancelled) {
          console.error("Failed to load messages:", error);
          showToast("Unable to load conversation messages.");
        }
      } finally {
        if (!cancelled) {
          setLoadingMessages(false);
        }
      }
    }

    loadMessages();

    return () => {
      cancelled = true;
    };
  }, [selectedChatId]);

  // Keep the message list scrolled to the latest message.
  useEffect(() => {
    if (loadingMessages) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedChatId, messages.length, loadingMessages, sending]);

  // ==========================================
  // NEW CONVERSATION
  // ==========================================

  function startNewConversation() {
    stopSpeaking();
    setSelectedChatId(null);
    setInput("");
    clearChatTaskFailure();
    cancelRename();
    showToast("Started a new AI conversation.");
  }

  // ==========================================
  // SELECT CONVERSATION
  // ==========================================

  function loadConversation(chat) {
    stopSpeaking();
    setSelectedChatId(chat.id);
    clearChatTaskFailure();
    cancelRename();
  }

  // ==========================================
  // DELETE CONVERSATION
  // ==========================================

  async function handleDeleteConversation(event, chatId) {
    event.stopPropagation();

    try {
      cancelChatTasksForConversation(chatId);

      await withTokenRefresh(getToken, (token) =>
        deleteConversation(token, chatId),
      );

      const remaining = chats.filter(
        (chat) => chat.id !== chatId,
      );

      setChats(remaining);

      if (selectedChatId === chatId) {
        setSelectedChatId(remaining[0]?.id ?? null);
      }

      if (renamingChatId === chatId) {
        cancelRename();
      }

      if (failedAttempt?.conversationId === chatId) {
        clearChatTaskFailure(failedAttempt.taskId);
      }

      showToast("Conversation deleted.");
    } catch (error) {
      console.error(error);
      showToast("Unable to delete conversation.");
    }
  }

  // ==========================================
  // PIN / UNPIN CONVERSATION
  // ==========================================

  async function togglePin(event, chat) {
    event.stopPropagation();

    const nextPinned = !chat.pinned;

    try {
      await withTokenRefresh(getToken, (token) =>
        updateConversation(token, chat.id, {
          pinned: nextPinned,
        }),
      );

      setChats((prev) =>
        prev.map((item) =>
          item.id === chat.id
            ? { ...item, pinned: nextPinned }
            : item,
        ),
      );

      showToast(
        nextPinned
          ? `Pinned "${chat.title}".`
          : `Unpinned "${chat.title}".`,
      );
    } catch (error) {
      console.error(error);
      showToast("Unable to update conversation.");
    }
  }

  // ==========================================
  // RENAME CONVERSATION
  // ==========================================

  function startRenamingConversation(event, chat) {
    event.stopPropagation();
    setRenamingChatId(chat.id);
    setRenameValue(chat.title);
  }

  function cancelRename() {
    setRenamingChatId(null);
    setRenameValue("");
  }

  async function submitRename(event, chat) {
    event.preventDefault();
    event.stopPropagation();

    const title = renameValue.trim();

    if (!title) {
      showToast("Conversation title cannot be empty.");
      return;
    }

    if (title === chat.title) {
      cancelRename();
      return;
    }

    try {
      const result = await withTokenRefresh(getToken, (token) =>
        updateConversation(token, chat.id, {
          title,
        }),
      );

      setChats((prev) =>
        prev.map((item) =>
          item.id === chat.id
            ? {
                ...item,
                title: result.conversation?.title ?? title,
                meta: "Just now",
              }
            : item,
        ),
      );

      cancelRename();
      showToast("Conversation renamed.");
    } catch (error) {
      console.error("Rename failed:", error);
      showToast(error.message || "Unable to rename conversation.");
    }
  }

  // ==========================================
  // VOICE INPUT / SPEECH SYNTHESIS
  // ==========================================

  function stopListening() {
    const recognition = recognitionRef.current;
    if (recognition) {
      recognition.stop();
    }
  }

  function toggleListening() {
    if (sending) return;

    if (isListening) {
      stopListening();
      return;
    }

    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      showToast(
        "Voice input isn't supported in this browser. Try Chrome or Edge.",
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    speechBaseTextRef.current = input.trim()
      ? `${input.trim()} `
      : "";

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let transcript = "";

      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }

      const nextValue = `${speechBaseTextRef.current}${transcript}`
        .replace(/\s+/g, " ")
        .trimStart();

      setInput(nextValue);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      recognitionRef.current = null;

      if (event.error === "aborted") return;

      const errorMessages = {
        "not-allowed": "Microphone permission was denied.",
        "service-not-allowed": "Voice recognition is blocked in this browser.",
        "audio-capture": "No microphone was found.",
        "no-speech": "No speech detected. Please try again.",
        network: "Voice recognition needs a network connection.",
      };

      showToast(
        errorMessages[event.error] || "Voice input failed. Please try again.",
      );
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
    };

    try {
      recognitionRef.current = recognition;
      recognition.start();
    } catch (error) {
      console.error("Speech recognition failed:", error);
      recognitionRef.current = null;
      setIsListening(false);
      showToast("Unable to start voice input.");
    }
  }

  function stopSpeaking() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMessageId(null);
    setSpeechPaused(false);
  }

  function pauseSpeaking() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      setSpeechPaused(true);
    }
  }

  function resumeSpeaking() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      return;
    }

    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      setSpeechPaused(false);
    }
  }

  function toggleSpeakMessage(message) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      showToast("Read-aloud isn't supported in this browser.");
      return;
    }

    if (speakingMessageId === message.id) {
      stopSpeaking();
      return;
    }

    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(message.text);
    utterance.lang = "en-US";

    const clearIfCurrent = () => {
      setSpeakingMessageId((current) =>
        current === message.id ? null : current,
      );
      setSpeechPaused(false);
    };

    utterance.onend = clearIfCurrent;
    utterance.onerror = clearIfCurrent;

    setSpeakingMessageId(message.id);
    setSpeechPaused(false);
    window.speechSynthesis.speak(utterance);
  }

  // ==========================================
  // RENDER CHAT ITEM
  // ==========================================

  function renderChatItem(chat) {
    const isActive = chat.id === selectedChatId;
    const isPinned = Boolean(chat.pinned);
    const isRenaming = renamingChatId === chat.id;

    return (
      <div
        key={chat.id}
        className={`group flex items-center justify-between gap-gutter-xs rounded p-gutter-sm transition-colors duration-state-change ${
          isActive
            ? "border border-light-primary/30 bg-light-surface-container-low"
            : "hover:bg-light-surface-container-low/60"
        }`}
      >
        {isRenaming ? (
          <form
            onSubmit={(event) => submitRename(event, chat)}
            onClick={(event) => event.stopPropagation()}
            className="flex min-w-0 flex-1 items-center gap-gutter-xs"
          >
            <input
              type="text"
              autoFocus
              maxLength={120}
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") cancelRename();
              }}
              aria-label="Conversation title"
              className="min-w-0 flex-1 rounded border border-light-primary bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-title text-title-sm text-light-on-surface focus:outline-none focus:ring-1 focus:ring-light-primary"
            />

            <button
              type="submit"
              aria-label="Save conversation title"
              title="Save"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded bg-light-primary text-light-on-primary hover:bg-light-primary-container"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                check
              </span>
            </button>

            <button
              type="button"
              onClick={cancelRename}
              aria-label="Cancel rename"
              title="Cancel"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                close
              </span>
            </button>
          </form>
        ) : (
          <>
            <button
              type="button"
              onClick={() => loadConversation(chat)}
              className="flex min-w-0 flex-1 flex-col gap-gutter-xs text-left"
            >
              <span
                className={`truncate font-title text-title-sm ${
                  isActive
                    ? "text-light-primary"
                    : "text-light-on-surface"
                }`}
              >
                {chat.title}
              </span>

              <span className="truncate font-body text-body-sm text-light-on-surface-variant">
                {chat.meta}
              </span>
            </button>

            <div className="flex shrink-0 items-center gap-gutter-xs">
              <button
                type="button"
                onClick={(event) => startRenamingConversation(event, chat)}
                aria-label={`Rename conversation ${chat.title}`}
                title="Rename conversation"
                className="inline-flex h-7 w-7 items-center justify-center rounded text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container hover:text-light-on-surface"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  edit
                </span>
              </button>

              <button
                type="button"
                onClick={(event) => togglePin(event, chat)}
                aria-label={isPinned ? "Unpin conversation" : "Pin conversation"}
                aria-pressed={isPinned}
                title={isPinned ? "Unpin conversation" : "Pin conversation"}
                className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors duration-state-change ${
                  isPinned
                    ? "text-light-primary"
                    : "text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                }`}
              >
                <span
                  className="material-symbols-outlined text-title-md"
                  style={isPinned ? { fontVariationSettings: "'FILL' 1" } : undefined}
                  aria-hidden="true"
                >
                  push_pin
                </span>
              </button>

              <button
                type="button"
                onClick={(event) =>
                  handleDeleteConversation(event, chat.id)
                }
                aria-label="Delete conversation"
                className="inline-flex h-7 w-7 items-center justify-center rounded text-light-on-surface-variant opacity-0 transition-opacity hover:bg-light-error-container/50 hover:text-light-error group-hover:opacity-100 focus:opacity-100"
              >
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  delete
                </span>
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ==========================================
  // INPUT HELPERS
  // ==========================================

  function fillChat(text) {
    setInput(text);
    inputRef.current?.focus();
  }

  async function copyToClipboard(text, successMessage) {
    if (!text) {
      showToast("There is nothing to copy.");
      return;
    }

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMessage);
        return;
      }
      throw new Error("Clipboard API unavailable.");
    } catch {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = text;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.left = "-9999px";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        const copied = document.execCommand("copy");
        document.body.removeChild(textarea);

        if (!copied) throw new Error("Copy command failed.");
        showToast(successMessage);
      } catch {
        showToast(
          "Clipboard unavailable. Select the text and copy manually.",
        );
      }
    }
  }

  function copyMessage(text, label = "Response") {
    copyToClipboard(text, `${label} copied to clipboard.`);
  }

  function downloadMessageMarkdown(text) {
    const blob = new Blob([text], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "intellidocs-response.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast("Response downloaded as Markdown.");
  }

  function copyConversation() {
    if (messages.length === 0) {
      showToast("There are no messages to copy.");
      return;
    }

    const transcript = [
      `IntelliDocs Chat - ${selectedChat?.title || "Conversation"}`,
      "",
      ...messages.flatMap((message) => [
        `${message.role === "user" ? "You" : "IntelliDocs"}:`,
        message.text,
        "",
      ]),
    ]
      .join("\n")
      .trim();

    copyToClipboard(transcript, "Conversation copied to clipboard.");
  }

  // ==========================================
  // SEND / RETRY MESSAGE TO BACKEND / RAG
  // ==========================================

  async function submitQuestion(rawQuestion, options = {}) {
    const question = rawQuestion.trim();
    const conversationId = options.conversationId ?? selectedChatId;

    const existingTask = (getChatTaskSnapshot().activeTasks || []).find(
      (task) =>
        conversationId
          ? task.conversationId === conversationId
          : !task.conversationId,
    );

    if (!question || existingTask) return;

    const model = options.model ?? selectedModel;
    const modelInfo = aiModels.find((item) => item.id === model);

    if (!modelInfo?.installed) {
      showToast(
        "Select an installed Ollama model before sending a message.",
      );
      return;
    }

    if (isListening) {
      stopListening();
    }

    setInput("");

    const documentId =
      options.documentId !== undefined
        ? options.documentId
        : documentContext === "all"
          ? null
          : documentContext;

    if (options.conversationId) {
      setSelectedChatId(options.conversationId);
    }

    try {
      // The request runs outside this component so switching conversations
      // or pages does not cancel or block other AI responses.
      await runChatTask({
        getToken,
        question,
        conversationId,
        documentId,
        matchCount: preferences.ai.topK || 5,
        model,
      });
    } catch (error) {
      console.error("Chat error:", error);
    }
  }

  function sendChat(event) {
    event.preventDefault();
    submitQuestion(input);
  }

  function resendFailedQuestion() {
    if (!failedAttempt) return;

    const attempt = failedAttempt;

    clearChatTaskFailure(attempt.taskId);

    if (attempt.conversationId) {
      setSelectedChatId(attempt.conversationId);
    }

    submitQuestion(attempt.question, {
      conversationId: attempt.conversationId,
      documentId: attempt.documentId,
      model: attempt.model || selectedModel,
    });
  }

  // ==========================================
  // SEARCH AND SORT CONVERSATIONS
  // ==========================================

  const query = search.trim().toLowerCase();

  const visibleChats = chats.filter((chat) =>
    `${chat.title} ${chat.meta}`
      .toLowerCase()
      .includes(query),
  );

  const pinnedChats = visibleChats.filter(
    (chat) => chat.pinned,
  );

  const recentChats = visibleChats.filter(
    (chat) => !chat.pinned,
  );

  const aiModelAlert =
    aiModelsError ||
    (ollamaAvailable === false
      ? ollamaError ||
        "Ollama server is unavailable. Make sure it is running locally and try again."
      : null) ||
    (!aiModelsLoading &&
    aiModels.length > 0 &&
    !selectedModelAvailable
      ? "The selected model is not installed locally. Choose an installed model."
      : null);

  // ==========================================
  // UI
  // ==========================================

  return (
    <AppLayout
      title="AI Chat"
      searchPlaceholder="Search past conversations..."
      searchValue={search}
      onSearchChange={setSearch}
    >
      <main className="scrollbar-subtle grid min-h-0 flex-1 grid-cols-1 gap-gutter-md overflow-y-auto p-gutter-md lg:grid-cols-12 lg:grid-rows-[minmax(0,1fr)] lg:gap-gutter-lg lg:p-gutter-lg">
        <aside
          aria-label="Conversation history"
          className="flex max-h-72 min-h-0 flex-col gap-gutter-md overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md shadow-sm lg:col-span-4 lg:max-h-none"
        >
          <button
            type="button"
            onClick={startNewConversation}
            className="inline-flex w-full shrink-0 items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-title-lg">
              add
            </span>

            <span className="font-label text-label-lg">
              New Conversation
            </span>
          </button>

          <div className="scrollbar-subtle flex min-h-0 flex-1 flex-col gap-gutter-md overflow-y-auto pr-1">
            {loading ? (
              <p className="px-gutter-sm py-gutter-md text-body-sm text-light-on-surface-variant">
                Loading conversations...
              </p>
            ) : (
              <>
                {pinnedChats.length > 0 && (
                  <div className="flex flex-col gap-gutter-xs">
                    <span className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-light-primary">
                      Pinned Chats
                    </span>

                    {pinnedChats.map(renderChatItem)}
                  </div>
                )}

                <div className="flex flex-col gap-gutter-xs">
                  <span className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                    Recent Chats
                  </span>

                  {recentChats.map(renderChatItem)}

                  {visibleChats.length === 0 && (
                    <p className="px-gutter-sm py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                      {search
                        ? `No conversations match "${search}".`
                        : "No conversations yet."}
                    </p>
                  )}
                </div>
              </>
            )}
          </div>
        </aside>

        <section
          aria-label="Active conversation"
          className="flex min-h-[65vh] flex-col overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm sm:min-h-[480px] lg:col-span-8 lg:min-h-0"
        >
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-gutter-sm border-b border-light-outline-variant/60 bg-light-surface-container-low/60 px-gutter-md py-gutter-sm sm:gap-gutter-md sm:px-gutter-lg">
            <div className="flex min-w-0 items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-title-lg text-light-primary">
                chat_spark
              </span>

              <h1 className="truncate font-title text-title-md text-light-on-surface">
                {selectedChat?.title ?? "New Conversation"}
              </h1>

              {selectedChat && (
                <button
                  type="button"
                  onClick={(event) =>
                    togglePin(event, selectedChat)
                  }
                  className="inline-flex shrink-0 items-center gap-gutter-xs rounded border border-light-outline-variant/60 px-gutter-sm py-gutter-xs font-label text-label-sm"
                >
                  <span className="material-symbols-outlined text-title-sm">
                    push_pin
                  </span>

                  {selectedChat.pinned ? "Pinned" : "Pin"}
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-gutter-sm">
              {selectedChat && messages.length > 0 && (
                <button
                  type="button"
                  onClick={copyConversation}
                  title="Copy this conversation"
                  className="inline-flex items-center gap-gutter-xs rounded border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:border-light-primary hover:text-light-primary"
                >
                  <span
                    className="material-symbols-outlined text-title-sm"
                    aria-hidden="true"
                  >
                    content_copy
                  </span>
                  Copy chat
                </button>
              )}

              <label
                htmlFor="doc-selector"
                className="font-label text-label-md text-light-on-surface-variant"
              >
                Context:
              </label>

              <Select
                id="doc-selector"
                value={documentContext}
                onChange={(event) =>
                  setDocumentContext(event.target.value)
                }
                wrapperClassName="min-w-0 max-w-full"
                className="max-w-[260px]"
              >
                <option value="all">
                  All Indexed Documents ({indexedDocs.length})
                </option>

                {indexedDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="scrollbar-subtle flex min-h-0 flex-1 flex-col gap-gutter-md overflow-y-auto p-gutter-md sm:gap-gutter-lg sm:p-gutter-lg">
            {aiModelAlert && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-gutter-sm rounded-md border border-light-error/40 bg-light-error-container/40 p-gutter-md"
              >
                <div className="flex min-w-0 flex-1 items-start gap-gutter-sm">
                  <span
                    className="material-symbols-outlined text-title-lg text-light-error"
                    aria-hidden="true"
                  >
                    error
                  </span>

                  <p className="font-body text-body-sm text-light-error">
                    {aiModelAlert}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    refreshAiModels().catch(() => {})
                  }
                  className="inline-flex shrink-0 items-center gap-gutter-xs rounded border border-light-error/50 bg-light-surface-container-lowest px-gutter-md py-gutter-xs font-label text-label-md text-light-error hover:bg-light-surface-container-low"
                >
                  <span
                    className="material-symbols-outlined text-title-md"
                    aria-hidden="true"
                  >
                    refresh
                  </span>
                  Retry
                </button>
              </div>
            )}

            {loadingMessages ? (
              <p className="text-center text-light-on-surface-variant">
                Loading messages...
              </p>
            ) : messages.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-gutter-md text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
                  <span className="material-symbols-outlined text-headline-md">
                    chat_spark
                  </span>
                </span>

                <div className="flex max-w-sm flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Start a new conversation
                  </h2>

                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Ask a question across your indexed documents.
                    Answers include source citations from retrieved chunks.
                  </p>
                </div>
              </div>
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div
                    key={message.id}
                    className="flex justify-end"
                  >
                    <div className="flex max-w-[75%] flex-col items-end gap-gutter-xs">
                      <div className="rounded-md bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary">
                        <p className="whitespace-pre-wrap text-pretty font-body text-body-md leading-relaxed">
                          {message.text}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          copyMessage(message.text, "Question")
                        }
                        className="inline-flex items-center gap-1 rounded px-gutter-xs py-0.5 font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-lowest hover:text-light-on-surface"
                      >
                        <span
                          className="material-symbols-outlined text-title-sm"
                          aria-hidden="true"
                        >
                          content_copy
                        </span>
                        Copy
                      </button>
                    </div>
                  </div>
                ) : (
                  <div
                    key={message.id}
                    className="flex flex-col items-start gap-gutter-sm"
                  >
                    <div className="flex w-full max-w-[92%] min-w-0 flex-col gap-gutter-sm rounded-md border border-light-outline-variant/50 bg-light-surface-container-low p-gutter-md">
                      {message.model && (
                        <div className="flex flex-wrap items-center gap-gutter-xs font-label text-label-sm text-light-on-surface-variant">
                          <span
                            className="material-symbols-outlined text-title-sm"
                            aria-hidden="true"
                          >
                            memory
                          </span>

                          <span>
                            Generated by{" "}
                            {getModelDisplayName(
                              message.model,
                              aiModels,
                            )}
                          </span>
                        </div>
                      )}

                      <MarkdownMessage text={message.text} />

                      {preferences.ai.showCitations &&
                        message.sources?.length > 0 && (
                          <div className="flex flex-wrap gap-gutter-xs">
                            {message.sources.map(
                              (source, index) => {
                                const doc = documents.find(
                                  (item) =>
                                    item.id === source.document_id,
                                );

                                return (
                                  <Link
                                    key={`${source.document_id}-${source.chunk_index}-${index}`}
                                    to={`/documents`}
                                    title={source.content}
                                    className="inline-flex items-center gap-gutter-xs rounded border border-light-primary/40 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-light-primary hover:bg-light-primary hover:text-light-on-primary"
                                  >
                                    <span className="material-symbols-outlined text-title-md">
                                      description
                                    </span>

                                    <span className="font-label text-label-md">
                                      {doc?.name || "Source"} · Chunk{" "}
                                      {(source.chunk_index ?? 0) + 1}
                                    </span>
                                  </Link>
                                );
                              },
                            )}
                          </div>
                        )}

                      <div className="flex flex-wrap items-center gap-gutter-xs self-end">
                        {speakingMessageId === message.id ? (
                          <>
                            <button
                              type="button"
                              onClick={
                                speechPaused
                                  ? resumeSpeaking
                                  : pauseSpeaking
                              }
                              aria-label={
                                speechPaused
                                  ? "Resume reading response"
                                  : "Pause reading response"
                              }
                              className="inline-flex items-center gap-1 rounded bg-light-primary/10 px-gutter-xs py-0.5 font-label text-label-sm text-light-primary transition-colors duration-state-change"
                            >
                              <span
                                className="material-symbols-outlined text-title-sm"
                                aria-hidden="true"
                              >
                                {speechPaused ? "play_arrow" : "pause"}
                              </span>

                              {speechPaused ? "Resume" : "Pause"}
                            </button>

                            <button
                              type="button"
                              onClick={stopSpeaking}
                              aria-label="Stop reading response"
                              className="inline-flex items-center gap-1 rounded bg-light-error-container px-gutter-xs py-0.5 font-label text-label-sm text-light-error transition-colors duration-state-change"
                            >
                              <span
                                className="material-symbols-outlined text-title-sm"
                                aria-hidden="true"
                              >
                                stop_circle
                              </span>

                              Stop
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              toggleSpeakMessage(message)
                            }
                            aria-label="Read response aloud"
                            className="inline-flex items-center gap-1 rounded px-gutter-xs py-0.5 font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-lowest hover:text-light-on-surface"
                          >
                            <span
                              className="material-symbols-outlined text-title-sm"
                              aria-hidden="true"
                            >
                              volume_up
                            </span>

                            Listen
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            copyMessage(message.text)
                          }
                          className="inline-flex items-center gap-1 rounded px-gutter-xs py-0.5 font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-lowest hover:text-light-on-surface"
                        >
                          <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                            content_copy
                          </span>

                          Copy
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            downloadMessageMarkdown(message.text)
                          }
                          aria-label="Download response as Markdown file"
                          className="inline-flex items-center gap-1 rounded px-gutter-xs py-0.5 font-label text-label-sm text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-lowest hover:text-light-on-surface"
                        >
                          <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                            download
                          </span>

                          Download .md
                        </button>
                      </div>
                    </div>
                  </div>
                ),
              )
            )}

            {failedAttempt && !sending && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-gutter-md rounded-md border border-light-error/40 bg-light-error-container/40 p-gutter-md"
              >
                <div className="flex min-w-0 flex-1 items-start gap-gutter-sm">
                  <span className="material-symbols-outlined text-title-lg text-light-error" aria-hidden="true">
                    error
                  </span>

                  <div className="flex min-w-0 flex-col gap-gutter-xs">
                    <p className="font-label text-label-md text-light-error">
                      Message failed to send
                    </p>

                    <p
                      className="truncate font-body text-body-sm text-light-on-surface"
                      title={failedAttempt.question}
                    >
                      “{failedAttempt.question}”
                    </p>

                    <p className="font-body text-body-sm text-light-on-surface-variant">
                      {failedAttempt.message}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={resendFailedQuestion}
                  className="inline-flex shrink-0 items-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm font-label text-label-md text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container"
                >
                  <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                    refresh
                  </span>
                  Resend
                </button>
              </div>
            )}

            {sending && currentTask && (
              <div className="flex flex-col gap-gutter-sm">
                {currentTask.question && (
                  <div className="flex justify-end">
                    <div className="max-w-[75%] rounded-md bg-light-primary/80 px-gutter-md py-gutter-sm text-light-on-primary">
                      <p className="whitespace-pre-wrap text-pretty font-body text-body-md leading-relaxed">
                        {currentTask.question}
                      </p>
                    </div>
                  </div>
                )}

                <p className="flex items-center gap-gutter-xs text-sm text-light-primary">
                  <span
                    className="h-4 w-4 animate-spin rounded-full border-2 border-light-primary/30 border-t-light-primary"
                    aria-hidden="true"
                  />
                  IntelliDocs is thinking
                  {currentTask.model
                    ? ` with ${getModelDisplayName(
                        currentTask.model,
                        aiModels,
                      )}`
                    : ""}
                  ...
                </p>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <div className="flex shrink-0 flex-col gap-gutter-sm border-t border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md sm:gap-gutter-md sm:p-gutter-lg">
            <div className="flex flex-wrap gap-gutter-xs">
              {[
                "Summarize this document",
                "Explain the main concepts",
                "What are the key findings?",
                "Generate important questions",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => fillChat(suggestion)}
                  className={suggestionClass}
                >
                  <span className="font-label text-label-md">
                    {suggestion}
                  </span>
                </button>
              ))}
            </div>

            <form
              onSubmit={sendChat}
              className="flex flex-col gap-gutter-sm sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 flex-col gap-gutter-xs sm:relative sm:flex-1 sm:flex-row sm:items-center sm:gap-0">
                <input
                  ref={inputRef}
                  type="text"
                  value={input}
                  onChange={(event) =>
                    setInput(event.target.value)
                  }
                  disabled={sending}
                  aria-label="Ask IntelliDocs anything about your selected documents"
                  placeholder={
                    isListening
                      ? "Listening... speak now"
                      : "Ask IntelliDocs anything about your selected documents..."
                  }
                  className="w-full min-w-0 rounded border border-light-outline-variant/60 bg-light-surface-container-low py-gutter-sm pl-gutter-md pr-4 text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:outline-none sm:pr-[190px]"
                />

                <div className="relative flex items-center justify-end sm:absolute sm:right-2 sm:top-1/2 sm:-translate-y-1/2">
                  <select
                    id="model-selector"
                    aria-label="AI model"
                    value={selectedModel}
                    onChange={(event) => {
                      const nextModel = aiModels.find(
                        (model) => model.id === event.target.value,
                      );

                      if (!nextModel?.installed) {
                        showToast(
                          "That model is not installed in Ollama.",
                        );
                        return;
                      }

                      setSelectedModel(nextModel.id);
                    }}
                    disabled={
                      sending ||
                      aiModelsLoading ||
                      aiModels.length === 0
                    }
                    className="w-full cursor-pointer appearance-none truncate rounded-full border-0 bg-transparent py-1 pl-2 pr-6 font-label text-label-sm text-light-on-surface-variant outline-none transition-colors duration-state-change hover:text-light-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary/25 disabled:cursor-not-allowed disabled:opacity-60 sm:w-[178px]"
                  >
                    {aiModels.length === 0 && (
                      <option value={selectedModel}>
                        {aiModelsLoading
                          ? "Loading models..."
                          : "Models unavailable"}
                      </option>
                    )}

                    {aiModels.map((model) => (
                      <option
                        key={model.id}
                        value={model.id}
                        disabled={!model.installed}
                      >
                        {model.display_name}
                        {model.is_default ? " · Default" : ""}
                        {model.installed ? "" : " · Not installed"}
                      </option>
                    ))}
                  </select>

                  <span
                    className="material-symbols-outlined pointer-events-none absolute right-1 text-title-sm text-light-on-surface-variant"
                    aria-hidden="true"
                  >
                    expand_more
                  </span>
                </div>
              </div>

              <div className="flex shrink-0 items-center justify-end gap-gutter-sm sm:justify-start">
                <button
                  type="button"
                  onClick={toggleListening}
                  disabled={sending}
                  aria-label={
                    isListening ? "Stop voice input" : "Start voice input"
                  }
                  aria-pressed={isListening}
                  title={isListening ? "Stop voice input" : "Voice input"}
                  className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded border transition-colors duration-state-change disabled:cursor-not-allowed disabled:opacity-50 ${
                    isListening
                      ? "animate-pulse border-light-error bg-light-error-container text-light-error"
                      : "border-light-outline-variant/60 bg-light-surface-container-low text-light-on-surface-variant hover:border-light-primary hover:text-light-primary"
                  }`}
                >
                  <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                    {isListening ? "stop_circle" : "mic"}
                  </span>
                </button>

                {sending && currentTask ? (
                  <button
                    type="button"
                    onClick={() => cancelChatTask(currentTask.taskId)}
                    aria-label="Cancel AI response"
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-gutter-xs rounded border border-light-error/50 bg-light-error-container px-gutter-md py-gutter-sm text-light-error transition-colors duration-state-change hover:bg-light-error-container/70"
                  >
                    <span className="font-label text-label-lg">
                      Cancel
                    </span>

                    <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                      close
                    </span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    disabled={
                      sending ||
                      !input.trim() ||
                      !selectedModelAvailable
                    }
                    className="inline-flex h-10 shrink-0 items-center justify-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary transition-colors duration-state-change hover:bg-light-primary-container disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span className="font-label text-label-lg">
                      Send
                    </span>

                    <span className="material-symbols-outlined text-title-md">
                      send
                    </span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </section>
      </main>
    </AppLayout>
  );
}