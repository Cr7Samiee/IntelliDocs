const sizeClasses = {
  sm: "py-gutter-sm text-body-sm",
  md: "py-gutter-sm text-body-md",
};

export default function Select({
  size = "sm",
  className = "",
  wrapperClassName = "",
  children,
  ...props
}) {
  return (
    <div className={`group relative inline-flex max-w-full items-center ${wrapperClassName}`}>
      <select
        {...props}
        className={`cursor-pointer appearance-none rounded border border-light-outline-variant/60 bg-light-surface-container-lowest bg-none pl-gutter-md pr-10 text-light-on-surface shadow-sm transition-colors duration-state-change ease-state-change hover:border-light-outline-variant focus:border-light-primary focus:bg-light-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-light-primary/25 disabled:cursor-not-allowed disabled:opacity-60 ${sizeClasses[size] ?? sizeClasses.sm} ${className}`}
      >
        {children}
      </select>
      <span
        className="material-symbols-outlined pointer-events-none absolute right-gutter-sm text-title-lg text-light-on-surface-variant transition-colors duration-state-change group-focus-within:text-light-primary"
        aria-hidden="true"
      >
        expand_more
      </span>
    </div>
  );
}
