import { useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import Select from "../components/Select";
import { useToast } from "../components/useToast";
import { useWorkspace } from "../context/useWorkspace";

const suggestionClass =
  "rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-sm py-gutter-xs text-light-on-surface-variant transition-colors duration-state-change hover:text-light-primary";

export default function AiChat() {
  const showToast = useToast();
  const [searchParams] = useSearchParams();
  const { chats, setChats, documents, preferences } = useWorkspace();

  const indexedDocs = documents.filter((doc) => doc.status === "Completed");
  const requestedDocId = searchParams.get("doc");
  const initialDocContext =
    indexedDocs.find((doc) => doc.id === requestedDocId)?.id ??
    indexedDocs[0]?.id ??
    "all";

  const inputRef = useRef(null);
  const [search, setSearch] = useState("");
  const [selectedChatId, setSelectedChatId] = useState(
    requestedDocId ? null : (chats[0]?.id ?? null),
  );
  const [documentContext, setDocumentContext] = useState(initialDocContext);
  const [input, setInput] = useState("");

  const selectedChat = chats.find((chat) => chat.id === selectedChatId) ?? null;
  const messages = selectedChat?.messages ?? [];

  const query = search.trim().toLowerCase();
  const visibleChats = chats.filter((chat) =>
    `${chat.title} ${chat.meta}`.toLowerCase().includes(query),
  );
  const pinnedChats = visibleChats.filter((chat) => chat.pinned);
  const recentChats = visibleChats.filter((chat) => !chat.pinned);

  function startNewConversation() {
    setSelectedChatId(null);
    setInput("");
    showToast("Started a new AI conversation.");
  }

  function loadConversation(chat) {
    setSelectedChatId(chat.id);
    if (chat.documentId) {
      setDocumentContext(chat.documentId);
    }
  }

  function deleteConversation(event, chatId) {
    event.stopPropagation();
    setChats((prev) => prev.filter((item) => item.id !== chatId));
    if (selectedChatId === chatId) {
      setSelectedChatId(null);
    }
    showToast("Conversation deleted.");
  }

  function togglePin(event, chat) {
    event.stopPropagation();
    const nextPinned = !chat.pinned;
    setChats((prev) =>
      prev.map((item) =>
        item.id === chat.id ? { ...item, pinned: nextPinned } : item,
      ),
    );
    showToast(
      nextPinned ? `Pinned "${chat.title}".` : `Unpinned "${chat.title}".`,
    );
  }

  function renderChatItem(chat) {
    const isActive = chat.id === selectedChatId;
    const isPinned = Boolean(chat.pinned);

    return (
      <div
        key={chat.id}
        className={`group flex items-center justify-between gap-gutter-xs rounded p-gutter-sm transition-colors duration-state-change ${
          isActive
            ? "border border-light-primary/30 bg-light-surface-container-low"
            : "hover:bg-light-surface-container-low/60"
        }`}
      >
        <button
          type="button"
          onClick={() => loadConversation(chat)}
          className="flex min-w-0 flex-1 flex-col gap-gutter-xs text-left"
        >
          <span
            className={`truncate font-title text-title-sm ${
              isActive ? "text-light-primary" : "text-light-on-surface"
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
            onClick={(event) => togglePin(event, chat)}
            aria-label={isPinned ? `Unpin conversation ${chat.title}` : `Pin conversation ${chat.title}`}
            aria-pressed={isPinned}
            title={isPinned ? "Unpin conversation" : "Pin conversation"}
            className={`inline-flex h-7 w-7 items-center justify-center rounded transition-colors duration-state-change ${
              isPinned
                ? "text-light-primary hover:bg-light-primary/10"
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
            onClick={(event) => deleteConversation(event, chat.id)}
            aria-label={`Delete conversation ${chat.title}`}
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded text-light-on-surface-variant opacity-0 transition-opacity hover:bg-light-error-container/50 hover:text-light-error group-hover:opacity-100 focus:opacity-100"
          >
            <span className="material-symbols-outlined text-title-md" aria-hidden="true">
              delete
            </span>
          </button>
        </div>
      </div>
    );
  }

  function fillChat(text) {
    setInput(text);
    inputRef.current?.focus();
  }

  async function copyMessage(text) {
    try {
      await navigator.clipboard.writeText(text);
      showToast("Response copied to clipboard.");
    } catch {
      showToast("Clipboard unavailable in this browser context.");
    }
  }

  function sendChat(event) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    const newMessages = [
      { id: `user-${Date.now()}`, role: "user", text: trimmed },
    ];

    if (selectedChat) {
      setChats((prev) =>
        prev.map((chat) =>
          chat.id === selectedChat.id
            ? { ...chat, messages: [...chat.messages, ...newMessages] }
            : chat,
        ),
      );
    } else {
      const newChatId = `chat-${Date.now()}`;
      const newChat = {
        id: newChatId,
        title: trimmed.length > 36 ? `${trimmed.slice(0, 36)}...` : trimmed,
        documentId: documentContext,
        meta: "Just now",
        pinned: false,
        messages: newMessages,
      };
      setChats((prev) => [newChat, ...prev]);
      setSelectedChatId(newChatId);
    }

    setInput("");
  }

  return (
    <AppLayout
      title="AI Chat"
      searchPlaceholder="Search past conversations..."
      searchValue={search}
      onSearchChange={setSearch}
    >
      <main className="grid flex-1 grid-cols-1 items-stretch gap-gutter-lg p-gutter-md lg:grid-cols-12 lg:p-gutter-lg">
        <aside
          aria-label="Conversation history"
          className="flex flex-col gap-gutter-md rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-md shadow-sm lg:col-span-4"
        >
          <button
            type="button"
            onClick={startNewConversation}
            className="inline-flex w-full items-center justify-center gap-gutter-sm rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary shadow-sm transition-colors duration-state-change hover:bg-light-primary-container"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-lg">New Conversation</span>
          </button>

          <div className="flex flex-col gap-gutter-md">
            {pinnedChats.length > 0 && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-light-primary">
                  Pinned Chats
                </span>
                {pinnedChats.map(renderChatItem)}
              </div>
            )}

            {(recentChats.length > 0 || visibleChats.length === 0) && (
              <div className="flex flex-col gap-gutter-xs">
                <span className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
                  Recent Chats
                </span>

                {recentChats.map(renderChatItem)}

                {visibleChats.length === 0 && (
                  <p className="px-gutter-sm py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                    {search ? `No conversations match “${search}”.` : "No conversations yet."}
                  </p>
                )}
              </div>
            )}
          </div>
        </aside>

        <section
          aria-label="Active conversation"
          className="flex flex-col justify-between overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant/60 bg-light-surface-container-low/60 px-gutter-lg py-gutter-sm">
            <div className="flex min-w-0 items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-title-lg text-light-primary"
                aria-hidden="true"
              >
                chat_spark
              </span>
              <h1 className="truncate font-title text-title-md text-light-on-surface">
                {selectedChat?.title ?? "New Conversation"}
              </h1>
              {selectedChat && (
                <button
                  type="button"
                  onClick={(event) => togglePin(event, selectedChat)}
                  aria-pressed={Boolean(selectedChat.pinned)}
                  title={selectedChat.pinned ? "Unpin conversation" : "Pin conversation"}
                  className={`inline-flex shrink-0 items-center gap-gutter-xs rounded border px-gutter-sm py-gutter-xs font-label text-label-sm transition-colors duration-state-change ${
                    selectedChat.pinned
                      ? "border-light-primary/40 bg-light-primary/10 text-light-primary"
                      : "border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant hover:text-light-on-surface"
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-title-sm"
                    style={
                      selectedChat.pinned
                        ? { fontVariationSettings: "'FILL' 1" }
                        : undefined
                    }
                    aria-hidden="true"
                  >
                    push_pin
                  </span>
                  {selectedChat.pinned ? "Pinned" : "Pin"}
                </button>
              )}
            </div>

            <div className="flex items-center gap-gutter-sm">
              <label
                htmlFor="doc-selector"
                className="font-label text-label-md text-light-on-surface-variant"
              >
                Context:
              </label>
              <Select
                id="doc-selector"
                value={documentContext}
                onChange={(event) => setDocumentContext(event.target.value)}
                className="max-w-[260px]"
              >
                <option value="all">All Indexed Documents ({indexedDocs.length})</option>
                {indexedDocs.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="flex flex-1 flex-col gap-gutter-lg overflow-y-auto p-gutter-lg">
            {messages.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-gutter-md text-center">
                <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-light-surface-container-low text-light-primary">
                  <span
                    className="material-symbols-outlined text-headline-md"
                    aria-hidden="true"
                  >
                    chat_spark
                  </span>
                </span>
                <div className="flex max-w-sm flex-col gap-gutter-xs">
                  <h2 className="font-headline text-headline-sm text-light-on-surface">
                    Start a new conversation
                  </h2>
                  <p className="font-body text-body-md text-light-on-surface-variant">
                    Ask a question across your indexed documents. Answers will include source
                    citations from the retrieved chunks.
                  </p>
                </div>
              </div>
            ) : (
              messages.map((message) =>
                message.role === "user" ? (
                  <div key={message.id} className="flex justify-end">
                    <div className="max-w-[75%] rounded-md bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary">
                      <p className="font-body text-body-md">{message.text}</p>
                    </div>
                  </div>
                ) : (
                  <div
                    key={message.id}
                    className="flex flex-col items-start gap-gutter-sm"
                  >
                    <div className="flex max-w-[85%] flex-col gap-gutter-sm rounded-md border border-light-outline-variant/50 bg-light-surface-container-low p-gutter-md">
                      <p className="text-pretty font-body text-body-md text-light-on-surface">
                        {message.text}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                        {preferences.ai.showCitations && message.sources?.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-gutter-xs">
                            {message.sources.map((source) => (
                              <Link
                                key={source.label}
                                to={source.to}
                                className="inline-flex items-center gap-gutter-xs rounded border border-light-primary/40 bg-light-surface-container-lowest px-gutter-sm py-gutter-xs text-light-primary transition-colors duration-state-change hover:bg-light-primary hover:text-light-on-primary"
                              >
                                <span
                                  className="material-symbols-outlined text-title-md"
                                  aria-hidden="true"
                                >
                                  {source.icon}
                                </span>
                                <span className="font-label text-label-md">{source.label}</span>
                              </Link>
                            ))}
                          </div>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => copyMessage(message.text)}
                          aria-label="Copy response"
                          className="inline-flex items-center gap-1 rounded px-gutter-xs py-0.5 font-label text-label-sm text-light-on-surface-variant hover:bg-light-surface-container-lowest hover:text-light-on-surface"
                        >
                          <span className="material-symbols-outlined text-title-sm" aria-hidden="true">
                            content_copy
                          </span>
                          Copy
                        </button>
                      </div>
                    </div>
                  </div>
                ),
              )
            )}
          </div>

          <div className="flex flex-col gap-gutter-md border-t border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-lg">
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
                  <span className="font-label text-label-md">{suggestion}</span>
                </button>
              ))}
            </div>

            <form onSubmit={sendChat} className="flex items-center gap-gutter-sm">
              <input
                ref={inputRef}
                type="text"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                aria-label="Ask IntelliDocs anything about your selected documents"
                placeholder="Ask IntelliDocs anything about your selected documents..."
                className="flex-1 rounded border border-light-outline-variant/60 bg-light-surface-container-low px-gutter-md py-gutter-sm text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center justify-center gap-gutter-xs rounded bg-light-primary px-gutter-md py-gutter-sm text-light-on-primary transition-colors duration-state-change hover:bg-light-primary-container"
              >
                <span className="font-label text-label-lg">Send</span>
                <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                  send
                </span>
              </button>
            </form>
          </div>
        </section>
      </main>
    </AppLayout>
  );
}
