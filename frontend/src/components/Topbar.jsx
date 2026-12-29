import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "../context/useWorkspace";
import {
  getChatTaskSnapshot,
  subscribeChatTask,
} from "../services/chatTask";
import Avatar from "./Avatar";
import { useToast } from "./useToast";

export default function Topbar({
  title,
  breadcrumb,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  onMenuClick,
  onMenuPointerEnter,
}) {
  const navigate = useNavigate();
  const showToast = useToast();
  const {
    user,
    preferences,
    toggleTheme,
    signOut,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    clearNotifications,
  } = useWorkspace();

  const [openMenu, setOpenMenu] = useState(null);
  const rightActionsRef = useRef(null);
  const chatTaskSnapshot = useSyncExternalStore(
    subscribeChatTask,
    getChatTaskSnapshot,
    getChatTaskSnapshot,
  );
  const isAiThinking = (chatTaskSnapshot.activeTasks?.length || 0) > 0;

  useEffect(() => {
    if (!openMenu) return undefined;
    function handleOutsideClick(event) {
      if (rightActionsRef.current && !rightActionsRef.current.contains(event.target)) {
        setOpenMenu(null);
      }
    }
    function handleEscape(event) {
      if (event.key === "Escape") setOpenMenu(null);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [openMenu]);

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-gutter-sm border-b border-light-outline-variant bg-light-surface-container-low px-gutter-md sm:gap-gutter-md sm:px-gutter-lg lg:px-page-margin">
      <div className="flex min-w-0 flex-1 items-center gap-gutter-sm sm:gap-gutter-lg">
        <button
          type="button"
          onClick={onMenuClick}
          onPointerEnter={onMenuPointerEnter}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant transition-colors duration-state-change hover:border-light-primary/40 hover:bg-light-surface-container-high/70 hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary lg:hidden"
        >
          <span className="material-symbols-outlined text-title-lg" aria-hidden="true">
            menu
          </span>
        </button>

        {breadcrumb ?? (
          <nav aria-label="Breadcrumb" className="hidden shrink-0 items-center gap-gutter-xs sm:flex">
            <span className="font-title text-title-md text-light-on-surface">{title}</span>
          </nav>
        )}

        {searchPlaceholder && (
          <form
            role="search"
            onSubmit={(event) => event.preventDefault()}
            className="relative flex w-full max-w-md items-center"
          >
            <span
              className="material-symbols-outlined pointer-events-none absolute left-3 text-title-lg text-light-on-surface-variant"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={searchValue}
              onChange={(event) => onSearchChange?.(event.target.value)}
              className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low py-gutter-sm pl-10 pr-4 text-body-md text-light-on-surface transition-colors duration-state-change placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary sm:pr-10"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="absolute right-2 hidden h-7 w-7 items-center justify-center rounded-sm text-light-on-surface-variant hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary sm:inline-flex"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>
        )}
      </div>

      <div ref={rightActionsRef} className="relative flex shrink-0 items-center gap-gutter-sm sm:gap-gutter-md">
        {isAiThinking && (
          <button
            type="button"
            onClick={() => navigate("/chat")}
            title="AI is generating a response. Open AI Chat."
            className="inline-flex items-center gap-gutter-xs rounded-full border border-light-primary/40 bg-light-primary/10 px-gutter-sm py-gutter-xs font-label text-label-sm text-light-primary transition-colors duration-state-change hover:bg-light-primary/20"
          >
            <span
              className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-light-primary/30 border-t-light-primary"
              aria-hidden="true"
            />
            <span className="hidden sm:inline">AI thinking</span>
          </button>
        )}

        <button
          type="button"
          aria-expanded={openMenu === "notifications"}
          aria-label={`Notifications (${unreadCount} unread)`}
          onClick={() =>
            setOpenMenu((prev) => (prev === "notifications" ? null : "notifications"))
          }
          className="relative inline-flex h-10 w-10 items-center justify-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
            notifications
          </span>
          {unreadCount > 0 && (
            <span
              role="status"
              aria-hidden="true"
              className="absolute right-2 top-2 inline-block h-2 w-2 rounded-full bg-light-primary"
            />
          )}
        </button>

        {openMenu === "notifications" && (
          <div
            role="dialog"
            aria-label="Notifications"
            className="absolute right-0 top-12 z-30 flex w-72 max-w-[calc(100vw-2rem)] flex-col rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest shadow-lg sm:w-96"
          >
            <div className="flex items-center justify-between border-b border-light-outline-variant/40 px-gutter-md py-gutter-sm">
              <span className="font-title text-title-sm text-light-on-surface">
                Notifications {unreadCount > 0 ? `(${unreadCount})` : ""}
              </span>
              <div className="flex items-center gap-gutter-sm">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllNotificationsRead}
                    className="font-label text-label-sm text-light-primary hover:underline"
                  >
                    Mark all read
                  </button>
                )}
                {notifications.length > 0 && (
                  <button
                    type="button"
                    onClick={clearNotifications}
                    className="font-label text-label-sm text-light-on-surface-variant hover:text-light-on-surface"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <div className="flex max-h-80 flex-col divide-y divide-light-outline-variant/40 overflow-y-auto">
              {notifications.length === 0 ? (
                <p className="p-gutter-lg text-center font-body text-body-sm text-light-on-surface-variant">
                  You&apos;re all caught up.
                </p>
              ) : (
                notifications.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      markNotificationRead(item.id);
                      setOpenMenu(null);
                      if (item.link) navigate(item.link);
                    }}
                    className={`flex items-start gap-gutter-sm p-gutter-md text-left transition-colors duration-state-change hover:bg-light-surface-container-low/60 ${
                      item.read ? "opacity-75" : "bg-light-surface-container-low/30"
                    }`}
                  >
                    <span
                      className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                        item.read ? "bg-transparent" : "bg-light-primary"
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-gutter-xs">
                        <p className="truncate font-title text-title-sm text-light-on-surface">
                          {item.title}
                        </p>
                        <span className="shrink-0 font-body text-body-sm text-light-on-surface-variant">
                          {item.time}
                        </span>
                      </div>
                      <p className="mt-0.5 font-body text-body-sm text-light-on-surface-variant">
                        {item.description}
                      </p>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>
        )}

        <div className="hidden h-6 w-px bg-light-outline-variant/60 sm:block" aria-hidden="true" />

        <button
          type="button"
          aria-expanded={openMenu === "account"}
          aria-haspopup="menu"
          onClick={() => setOpenMenu((prev) => (prev === "account" ? null : "account"))}
          className="flex items-center gap-gutter-sm rounded p-gutter-xs transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <Avatar className="h-9 w-9" />
          <div className="hidden flex-col items-start text-left sm:flex">
            <span className="font-title text-title-sm leading-tight text-light-on-surface">
              {user.name}
            </span>
            <span className="font-body text-body-sm leading-tight text-light-on-surface-variant">
              {user.email}
            </span>
          </div>
          <span
            className="material-symbols-outlined hidden text-title-md text-light-on-surface-variant sm:inline-block"
            aria-hidden="true"
          >
            expand_more
          </span>
        </button>

        {openMenu === "account" && (
          <div
            role="menu"
            className="absolute right-0 top-12 z-30 flex w-60 max-w-[calc(100vw-2rem)] flex-col gap-gutter-xs rounded-md border border-light-outline-variant/60 bg-light-surface-container-lowest p-gutter-xs shadow-lg"
          >
            <div className="border-b border-light-outline-variant/40 px-gutter-sm py-gutter-xs">
              <p className="truncate font-title text-title-sm text-light-on-surface">{user.name}</p>
              <p className="truncate font-body text-body-sm text-light-on-surface-variant">
                {user.plan}
              </p>
            </div>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpenMenu(null);
                navigate("/settings");
              }}
              className="flex items-center gap-gutter-sm rounded px-gutter-sm py-gutter-xs text-left font-label text-label-md text-light-on-surface hover:bg-light-surface-container-low"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                settings
              </span>
              Workspace Settings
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
              {preferences.theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpenMenu(null);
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
      </div>
    </header>
  );
}
