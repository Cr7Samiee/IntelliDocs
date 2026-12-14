import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import AppLayout from "../components/AppLayout";
import { useToast } from "../components/useToast";

const CHATS = [
  {
    id: "rag-chunking",
    title: "RAG Chunking & Embeddings",
    meta: "Enterprise_RAG_Architecture_v2.pdf · Today",
  },
  {
    id: "q4-pain-points",
    title: "Q4 Customer Pain Points",
    meta: "Q4_Customer_Research_Synthesis.docx · Dec 11",
  },
  {
    id: "clinical-methodology",
    title: "Clinical Trial Methodology",
    meta: "Clinical_Trial_Summary_Notes.txt · Dec 08",
  },
  {
    id: "onboarding-checklist",
    title: "Engineering Onboarding Checklist",
    meta: "Onboarding_Knowledge_Base.md · Dec 05",
  },
];

const INITIAL_MESSAGES = [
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
];

const suggestionClass =
  "rounded-full border border-light-outline-variant/50 bg-light-surface-container-low px-gutter-sm py-gutter-xs text-light-on-surface-variant transition-colors duration-state-change hover:text-light-primary";

export default function AiChat() {
  const showToast = useToast();
  const inputRef = useRef(null);
  const [search, setSearch] = useState("");
  const [selectedChatId, setSelectedChatId] = useState(CHATS[0].id);
  const [documentContext, setDocumentContext] = useState("rag");
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState(INITIAL_MESSAGES);

  const selectedChat = CHATS.find((chat) => chat.id === selectedChatId);
  const query = search.trim().toLowerCase();
  const visibleChats = CHATS.filter((chat) =>
    `${chat.title} ${chat.meta}`.toLowerCase().includes(query),
  );

  function startNewConversation() {
    setSelectedChatId(null);
    setMessages([]);
    setInput("");
    showToast("Started a new AI conversation.");
  }

  function loadConversation(chat) {
    setSelectedChatId(chat.id);
    setMessages(INITIAL_MESSAGES);
    showToast(`Loaded conversation: ${chat.title}`);
  }

  function fillChat(text) {
    setInput(text);
    inputRef.current?.focus();
  }

  function sendChat(event) {
    event.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;

    setMessages((current) => [
      ...current,
      { id: `user-${Date.now()}`, role: "user", text: trimmed },
      {
        id: `assistant-${Date.now()}`,
        role: "assistant",
        text: "I'm searching the indexed chunks for the most relevant passages. Once the FastAPI RAG endpoint is connected, the grounded answer and its source citations will appear here.",
        sources: [],
      },
    ]);
    showToast(`Querying RAG index for: "${trimmed}"`);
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

          <div className="flex flex-col gap-gutter-xs">
            <span className="px-gutter-sm font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
              Recent Chats
            </span>

            {visibleChats.map((chat) => {
              const isActive = chat.id === selectedChatId;
              return (
                <button
                  key={chat.id}
                  type="button"
                  onClick={() => loadConversation(chat)}
                  className={`flex w-full flex-col gap-gutter-xs rounded p-gutter-sm text-left transition-colors duration-state-change ${
                    isActive
                      ? "border border-light-primary/30 bg-light-surface-container-low"
                      : "hover:bg-light-surface-container-low/60"
                  }`}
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
              );
            })}

            {visibleChats.length === 0 && (
              <p className="px-gutter-sm py-gutter-md font-body text-body-sm text-light-on-surface-variant">
                No conversations match “{search}”.
              </p>
            )}
          </div>
        </aside>

        <section
          aria-label="Active conversation"
          className="flex flex-col justify-between overflow-hidden rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-sm lg:col-span-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-md border-b border-light-outline-variant/60 bg-light-surface-container-low/60 px-gutter-lg py-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span
                className="material-symbols-outlined text-title-lg text-light-primary"
                aria-hidden="true"
              >
                chat_spark
              </span>
              <h1 className="font-title text-title-md text-light-on-surface">
                {selectedChat?.title ?? "New Conversation"}
              </h1>
            </div>

            <div className="flex items-center gap-gutter-sm">
              <label
                htmlFor="doc-selector"
                className="font-label text-label-md text-light-on-surface-variant"
              >
                Context:
              </label>
              <select
                id="doc-selector"
                value={documentContext}
                onChange={(event) => setDocumentContext(event.target.value)}
                className="rounded border border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-md py-gutter-xs text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary"
              >
                <option value="rag">Enterprise_RAG_Architecture_v2.pdf</option>
                <option value="all">All Indexed Documents (142)</option>
                <option value="q4">Q4_Customer_Research_Synthesis.docx</option>
                <option value="clinical">Clinical_Trial_Summary_Notes.txt</option>
              </select>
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
                      {message.sources?.length > 0 && (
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
                      )}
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
