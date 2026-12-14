const VARIANTS = {
  success: {
    wrapper: "bg-success-container text-on-success-container",
    dot: "bg-success",
  },
  warning: {
    wrapper: "bg-warning-container text-on-warning-container",
    dot: "bg-warning",
  },
  error: {
    wrapper: "bg-light-error-container text-light-on-error-container",
    dot: "bg-light-error",
  },
  neutral: {
    wrapper: "bg-light-surface-container-low text-light-primary",
    dot: "bg-light-primary",
  },
};

export default function StatusBadge({ variant = "success", label, dot = true }) {
  const styles = VARIANTS[variant] ?? VARIANTS.neutral;

  return (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-full px-gutter-sm py-gutter-xs ${styles.wrapper}`}
    >
      {dot && (
        <span className={`h-1.5 w-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />
      )}
      <span className="font-label text-label-md">{label}</span>
    </span>
  );
}
