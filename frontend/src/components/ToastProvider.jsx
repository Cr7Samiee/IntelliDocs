import { useCallback, useEffect, useRef, useState } from "react";
import { ToastContext } from "./useToast";

export function ToastProvider({ children }) {
  const [message, setMessage] = useState("");
  const [visible, setVisible] = useState(false);
  const timerRef = useRef(null);

  const showToast = useCallback((nextMessage) => {
    setMessage(nextMessage);
    setVisible(true);
    window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => setVisible(false), 2800);
  }, []);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  return (
    <ToastContext.Provider value={showToast}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 flex items-center gap-gutter-sm rounded bg-light-inverse-surface px-gutter-md py-gutter-sm text-light-inverse-on-surface shadow-md transition-opacity duration-200 ${
          visible ? "opacity-100" : "pointer-events-none opacity-0"
        }`}
      >
        <span className="material-symbols-outlined text-title-md" aria-hidden="true">
          info
        </span>
        <span className="font-body text-body-sm">{message}</span>
      </div>
    </ToastContext.Provider>
  );
}
