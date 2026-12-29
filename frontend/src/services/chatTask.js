import { withTokenRefresh } from "./api";
import {
  cancelChatRequest,
  createConversation,
  deleteConversation,
  sendChatMessage,
} from "./chat";

let snapshot = {
  activeTasks: [],
  completions: [],
  failures: [],
  canceled: [],
};

const listeners = new Set();
const taskContexts = new Map();

function emit(partial) {
  snapshot = { ...snapshot, ...partial };
  listeners.forEach((listener) => listener(snapshot));
}

function createTaskId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function createAbortError() {
  try {
    return new DOMException("Request cancelled.", "AbortError");
  } catch {
    const error = new Error("Request cancelled.");
    error.name = "AbortError";
    return error;
  }
}

function isRetryableError(error) {
  if (error?.name === "AbortError") return false;
  if (!error?.status) return true;
  return error.status >= 500 || error.status === 429 || error.status === 408;
}

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(createAbortError());
      return;
    }

    function onAbort() {
      window.clearTimeout(timer);
      reject(createAbortError());
    }

    const timer = window.setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);

    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function sendMessageWithRetry(
  getToken,
  conversationId,
  question,
  documentId,
  matchCount,
  requestId,
  signal,
  model,
  onToken,
) {
  let lastError;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      if (signal?.aborted) {
        throw createAbortError();
      }

      return await withTokenRefresh(
        getToken,
        (token) =>
          sendChatMessage(
            token,
            conversationId,
            question,
            documentId,
            matchCount,
            { signal, requestId, model },
          ),
        { onToken },
      );
    } catch (error) {
      lastError = error;

      if (
        error?.name === "AbortError" ||
        signal?.aborted ||
        attempt === 1 ||
        !isRetryableError(error)
      ) {
        break;
      }

      await wait(700, signal);
    }
  }

  throw lastError;
}

export function subscribeChatTask(listener) {
  listeners.add(listener);
  listener(snapshot);
  return () => listeners.delete(listener);
}

export function getChatTaskSnapshot() {
  return snapshot;
}

export function clearChatTaskFailure(taskId) {
  if (!taskId) {
    if (snapshot.failures.length > 0) {
      emit({ failures: [] });
    }
    return;
  }

  if (snapshot.failures.some((failure) => failure.taskId === taskId)) {
    emit({
      failures: snapshot.failures.filter(
        (failure) => failure.taskId !== taskId,
      ),
    });
  }
}

export function cancelChatTask(taskId) {
  const task = snapshot.activeTasks.find(
    (item) => item.taskId === taskId,
  );

  if (!task) return false;

  const context = taskContexts.get(taskId);

  if (context) {
    context.cancelled = true;
    context.controller?.abort();
  }

  emit({
    activeTasks: snapshot.activeTasks.filter(
      (item) => item.taskId !== taskId,
    ),
    canceled: [
      ...snapshot.canceled.slice(-29),
      {
        taskId,
        question: task.question,
        conversationId: task.conversationId,
        createdConversationId:
          context?.createdConversationId ||
          task.createdConversation?.id ||
          null,
        canceledAt: Date.now(),
      },
    ],
  });

  const cancelPromise = context?.token
    ? cancelChatRequest(context.token, taskId).catch(() => {})
    : Promise.resolve();

  if (context?.token && context?.createdConversationId) {
    cancelPromise.finally(() => {
      deleteConversation(
        context.token,
        context.createdConversationId,
      ).catch(() => {});
    });
  }

  return true;
}

export function cancelChatTasksForConversation(conversationId) {
  if (!conversationId) return 0;

  const matchingTasks = snapshot.activeTasks.filter(
    (task) => task.conversationId === conversationId,
  );

  matchingTasks.forEach((task) => {
    cancelChatTask(task.taskId);
  });

  return matchingTasks.length;
}

export async function runChatTask({
  getToken,
  question,
  conversationId,
  documentId,
  matchCount,
  model,
}) {
  const taskId = createTaskId();
  const controller = new AbortController();
  let activeConversationId = conversationId || null;
  let createdConversation = null;

  taskContexts.set(taskId, {
    controller,
    cancelled: false,
    token: null,
    createdConversationId: null,
  });

  emit({
    activeTasks: [
      ...snapshot.activeTasks,
      {
        taskId,
        question,
        conversationId: activeConversationId,
        documentId,
        model,
        createdAt: Date.now(),
        createdConversation: null,
      },
    ],
  });

  try {
    const updateContextToken = (token) => {
      const context = taskContexts.get(taskId);
      if (context) {
        context.token = token;
      }
    };

    const context = taskContexts.get(taskId);

    if (context?.cancelled || controller.signal.aborted) {
      throw createAbortError();
    }

    if (!activeConversationId) {
      const title =
        question.length > 36 ? `${question.slice(0, 36)}...` : question;

      const created = await withTokenRefresh(
        getToken,
        (token) =>
          createConversation(token, title, {
            signal: controller.signal,
          }),
        { onToken: updateContextToken },
      );

      createdConversation = created.conversation;
      activeConversationId = created.conversation.id;

      if (context) {
        context.createdConversationId = activeConversationId;
      }

      if (context?.cancelled || controller.signal.aborted) {
        throw createAbortError();
      }

      emit({
        activeTasks: snapshot.activeTasks.map((task) =>
          task.taskId === taskId
            ? {
                ...task,
                conversationId: activeConversationId,
                createdConversation,
              }
            : task,
        ),
      });
    }

    const result = await sendMessageWithRetry(
      getToken,
      activeConversationId,
      question,
      documentId,
      matchCount,
      taskId,
      controller.signal,
      model,
      updateContextToken,
    );

    if (
      context?.cancelled ||
      controller.signal.aborted ||
      result?.cancelled
    ) {
      throw createAbortError();
    }

    taskContexts.delete(taskId);

    emit({
      activeTasks: snapshot.activeTasks.filter(
        (task) => task.taskId !== taskId,
      ),
      completions: [
        ...snapshot.completions.slice(-29),
        {
          taskId,
          question,
          conversationId: activeConversationId,
          createdConversation,
          result,
          completedAt: Date.now(),
        },
      ],
    });

    return result;
  } catch (error) {
    const context = taskContexts.get(taskId);
    taskContexts.delete(taskId);

    const wasCancelled =
      Boolean(context?.cancelled) ||
      error?.name === "AbortError" ||
      controller.signal.aborted;

    if (wasCancelled) {
      return null;
    }

    emit({
      activeTasks: snapshot.activeTasks.filter(
        (task) => task.taskId !== taskId,
      ),
      failures: [
        ...snapshot.failures.slice(-29),
        {
          taskId,
          question,
          conversationId: activeConversationId,
          documentId,
          model,
          message: error?.message || "Unable to generate AI response.",
        },
      ],
    });

    throw error;
  }
}
