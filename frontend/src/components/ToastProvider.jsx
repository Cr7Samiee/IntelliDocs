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
        className={`fixed bottom-4 left-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-gutter-sm rounded bg-light-inverse-surface px-gutter-md py-gutter-sm text-light-inverse-on-surface shadow-md transition-opacity duration-200 sm:bottom-6 sm:left-auto sm:right-6 sm:justify-start ${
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
