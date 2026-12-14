import { NavLink } from "react-router-dom";
import Avatar from "./Avatar";
import BrandMark from "./BrandMark";
import { useToast } from "./useToast";
import { USER } from "../data/user";

const WORKSPACE_LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/documents", label: "My Documents", icon: "folder_open" },
  { to: "/chat", label: "AI Chat", icon: "chat_bubble" },
];

const AI_TOOL_LINKS = [
  {
    label: "Summaries",
    icon: "summarize",
    message: "Summaries will open here once the RAG backend is connected.",
  },
  {
    label: "MCQ Generator",
    icon: "quiz",
    message: "MCQ Generator will open here once the RAG backend is connected.",
  },
];

const itemBase =
  "flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change";

function SectionLabel({ children }) {
  return (
    <span className="px-gutter-md font-label text-label-sm uppercase tracking-wider text-light-on-surface-variant">
      {children}
    </span>
  );
}

export default function Sidebar({ open, onNavigate }) {
  const showToast = useToast();

  return (
    <aside
      id="sidebar"
      className={`${
        open ? "flex translate-x-0" : "hidden lg:flex"
      } fixed inset-y-0 left-0 z-40 w-60 shrink-0 flex-col justify-between border-r border-light-outline-variant/60 bg-light-surface-container-lowest lg:static lg:z-auto lg:min-h-screen lg:translate-x-0`}
    >
      <div>
        <div className="flex h-16 items-center gap-gutter-sm border-b border-light-outline-variant/40 px-gutter-lg">
          <BrandMark />
          <span className="font-headline text-headline-sm tracking-tight text-light-on-surface">
            IntelliDocs
          </span>
        </div>

        <nav aria-label="Main navigation" className="flex flex-col gap-gutter-lg p-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <SectionLabel>Workspace</SectionLabel>
            {WORKSPACE_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                onClick={onNavigate}
                className={({ isActive }) =>
                  `${itemBase} ${
                    isActive
                      ? "bg-light-surface-container-low text-light-primary"
                      : "text-light-on-surface-variant hover:bg-light-surface-container-low/60 hover:text-light-on-surface"
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className="material-symbols-outlined text-title-lg"
                      style={isActive ? { fontVariationSettings: "'FILL' 1" } : undefined}
                      aria-hidden="true"
                    >
                      {link.icon}
                    </span>
                    <span className="font-label text-label-lg">{link.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <SectionLabel>AI Tools</SectionLabel>
            {AI_TOOL_LINKS.map((link) => (
              <button
                key={link.label}
                type="button"
                onClick={() => showToast(link.message)}
                className={`${itemBase} text-left text-light-on-surface-variant hover:bg-light-surface-container-low/60 hover:text-light-on-surface`}
              >
                <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                  {link.icon}
                </span>
                <span className="font-label text-label-lg">{link.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <SectionLabel>Preferences</SectionLabel>
            <button
              type="button"
              onClick={() => showToast("Settings will be available once accounts are connected.")}
              className={`${itemBase} text-left text-light-on-surface-variant hover:bg-light-surface-container-low/60 hover:text-light-on-surface`}
            >
              <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
                settings
              </span>
              <span className="font-label text-label-lg">Settings</span>
            </button>
          </div>
        </nav>
      </div>

      <div className="border-t border-light-outline-variant/40 p-gutter-md">
        <button
          type="button"
          onClick={() => showToast(`Account menu: ${USER.name} (${USER.plan})`)}
          className="flex w-full items-center justify-between gap-gutter-sm rounded p-gutter-xs text-left transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <div className="flex min-w-0 items-center gap-gutter-sm">
            <Avatar className="h-8 w-8" />
            <div className="min-w-0">
              <p className="truncate font-title text-title-sm text-light-on-surface">
                {USER.name}
              </p>
              <p className="truncate font-body text-body-sm text-light-on-surface-variant">
                {USER.email}
              </p>
            </div>
          </div>
          <span
            className="material-symbols-outlined shrink-0 text-title-md text-light-on-surface-variant"
            aria-hidden="true"
          >
            unfold_more
          </span>
        </button>
      </div>
    </aside>
  );
}
