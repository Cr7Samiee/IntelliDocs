import { useEffect, useRef, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useWorkspace } from "../context/useWorkspace";
import Avatar from "./Avatar";
import BrandMark from "./BrandMark";
import { useToast } from "./useToast";

const WORKSPACE_LINKS = [
  { to: "/dashboard", label: "Dashboard", icon: "dashboard" },
  { to: "/documents", label: "My Documents", icon: "folder_open" },
  { to: "/chat", label: "AI Chat", icon: "chat_bubble" },
];

const AI_TOOL_LINKS = [
  { to: "/summaries", label: "Summaries", icon: "summarize" },
  { to: "/mcqs", label: "MCQ Generator", icon: "quiz" },
  { to: "/flashcards", label: "Flashcards", icon: "style" },
];

const PREFERENCE_LINKS = [
  { to: "/settings", label: "Settings", icon: "settings" },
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

function SidebarNavGroup({ links, onNavigate }) {
  return links.map((link) => (
    <NavLink
      key={link.to}
      to={link.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `${itemBase} ${
          isActive
            ? "bg-light-primary/15 text-light-primary ring-1 ring-light-primary/30"
            : "text-light-on-surface-variant hover:bg-light-surface-container-high/70 hover:text-light-on-surface"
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
  ));
}

export default function Sidebar({ open, onNavigate, onPointerLeave }) {
  const navigate = useNavigate();
  const showToast = useToast();
  const { user, preferences, toggleTheme, signOut } = useWorkspace();
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const menuRef = useRef(null);

  useEffect(() => {
    if (!accountMenuOpen) return undefined;
    function handleOutsideClick(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setAccountMenuOpen(false);
      }
    }
    function handleEscape(event) {
      if (event.key === "Escape") setAccountMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [accountMenuOpen]);

  return (
    <aside
      id="sidebar"
      onPointerLeave={onPointerLeave}
      className={`${
        open ? "flex translate-x-0" : "hidden lg:flex"
      } fixed inset-y-0 left-0 z-40 w-60 max-w-[85vw] shrink-0 flex-col justify-between overflow-y-auto border-r border-light-outline-variant bg-light-surface-container-low lg:static lg:z-auto lg:h-full lg:max-w-none lg:translate-x-0`}
    >
      <div>
        <div className="flex h-16 items-center justify-between gap-gutter-sm border-b border-light-outline-variant px-gutter-lg">
          <NavLink
            to="/dashboard"
            onClick={onNavigate}
            className="flex min-w-0 items-center gap-gutter-sm"
          >
            <BrandMark />
            <span className="truncate font-headline text-headline-sm tracking-tight text-light-on-surface">
              IntelliDocs
            </span>
          </NavLink>

          <button
            type="button"
            onClick={onNavigate}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary lg:hidden"
          >
            <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <nav aria-label="Main navigation" className="flex flex-col gap-gutter-lg p-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <SectionLabel>Workspace</SectionLabel>
            <SidebarNavGroup links={WORKSPACE_LINKS} onNavigate={onNavigate} />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <SectionLabel>AI Tools</SectionLabel>
            <SidebarNavGroup links={AI_TOOL_LINKS} onNavigate={onNavigate} />
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <SectionLabel>Preferences</SectionLabel>
            <SidebarNavGroup links={PREFERENCE_LINKS} onNavigate={onNavigate} />
          </div>
        </nav>
      </div>

      <div ref={menuRef} className="relative border-t border-light-outline-variant/40 p-gutter-md">
        {accountMenuOpen && (
          <div
            role="menu"
            className="absolute bottom-full left-gutter-md right-gutter-md mb-gutter-xs flex flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xs shadow-lg"
          >
            <div className="border-b border-light-outline-variant/40 px-gutter-sm py-gutter-xs">
              <p className="font-label text-label-md text-light-on-surface">{user.plan}</p>
              <p className="truncate font-body text-body-sm text-light-on-surface-variant">
                {user.role ?? "Workspace Member"}
              </p>
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setAccountMenuOpen(false);
                onNavigate?.();
                navigate("/settings");
              }}
              className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                manage_accounts
              </span>
              Profile &amp; Settings
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                toggleTheme();
                showToast(
                  preferences.theme === "dark" ? "Switched to Light Mode." : "Switched to Dark Mode.",
                );
              }}
              className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                {preferences.theme === "dark" ? "light_mode" : "dark_mode"}
              </span>
              {preferences.theme === "dark" ? "Light Mode" : "Dark Mode"}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setAccountMenuOpen(false);
                onNavigate?.();
                await signOut();
                showToast("Signed out.");
                navigate("/login");
              }}
              className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-error hover:bg-light-error-container/40"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                logout
              </span>
              Sign Out
            </button>
          </div>
        )}

        <button
          type="button"
          aria-expanded={accountMenuOpen}
          aria-haspopup="menu"
          onClick={() => setAccountMenuOpen((prev) => !prev)}
          className="flex w-full items-center justify-between gap-gutter-sm rounded p-gutter-xs text-left transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <div className="flex min-w-0 items-center gap-gutter-sm">
            <Avatar className="h-8 w-8" />
            <div className="min-w-0">
              <p className="truncate font-title text-title-sm text-light-on-surface">
                {user.name}
              </p>
              <p className="truncate font-body text-body-sm text-light-on-surface-variant">
                {user.email}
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
