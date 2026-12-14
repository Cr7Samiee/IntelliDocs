import Avatar from "./Avatar";
import { useToast } from "./useToast";
import { USER } from "../data/user";

export default function Topbar({
  title,
  breadcrumb,
  searchPlaceholder,
  searchValue,
  onSearchChange,
  onMenuClick,
}) {
  const showToast = useToast();

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-gutter-md border-b border-light-outline-variant/60 bg-light-surface-container-lowest px-gutter-lg lg:px-page-margin">
      <div className="flex min-w-0 flex-1 items-center gap-gutter-lg">
        <button
          type="button"
          onClick={onMenuClick}
          aria-label="Open navigation menu"
          className="inline-flex h-10 w-10 items-center justify-center rounded border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container-low lg:hidden"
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
              className="w-full rounded border border-light-outline-variant/60 bg-light-surface-container-low py-gutter-sm pl-10 pr-10 text-body-md text-light-on-surface transition-colors duration-state-change placeholder:text-light-on-surface-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-1 focus:ring-light-primary"
            />
            <button
              type="submit"
              aria-label="Submit search"
              className="absolute right-2 inline-flex h-7 w-7 items-center justify-center rounded-sm text-light-on-surface-variant hover:text-light-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
            >
              <span className="material-symbols-outlined text-title-md" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </form>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-gutter-md">
        <button
          type="button"
          aria-label="Notifications (3 unread)"
          onClick={() => showToast("You have 3 unread notifications.")}
          className="relative inline-flex h-10 w-10 items-center justify-center rounded border border-light-outline-variant/60 bg-light-surface-container-lowest text-light-on-surface-variant transition-colors duration-state-change hover:bg-light-surface-container-low hover:text-light-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="material-symbols-outlined text-headline-sm" aria-hidden="true">
            notifications
          </span>
          <span
            role="status"
            aria-hidden="true"
            className="absolute right-2 top-2 inline-block h-2 w-2 rounded-full bg-light-primary"
          />
        </button>

        <div className="h-6 w-px bg-light-outline-variant/60" aria-hidden="true" />

        <button
          type="button"
          onClick={() => showToast(`Account menu: ${USER.name} (${USER.plan})`)}
          className="flex items-center gap-gutter-sm rounded p-gutter-xs transition-colors duration-state-change hover:bg-light-surface-container-low focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <Avatar className="h-9 w-9" />
          <div className="hidden flex-col items-start text-left sm:flex">
            <span className="font-title text-title-sm leading-tight text-light-on-surface">
              {USER.name}
            </span>
            <span className="font-body text-body-sm leading-tight text-light-on-surface-variant">
              {USER.email}
            </span>
          </div>
          <span
            className="material-symbols-outlined hidden text-title-md text-light-on-surface-variant sm:inline-block"
            aria-hidden="true"
          >
            expand_more
          </span>
        </button>
      </div>
    </header>
  );
}
