"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useOptionalWork } from "../../features/work/coordinator";

export type Toast = {
  text: string;
  tone?: "info" | "error";
  action?: { label: string; run: () => void | Promise<void> };
};
const ToastContext = createContext<(toast: Toast) => void>(() => {});
const isConnectivityToast = (text: string) => /bağlantı|çevrimdışı/i.test(text);

/** Tek seferde tek kısa bildirim var, varsa geri al ile 8 saniye sonra kalkıyor. Başarısız kaydın tek izi bu olamaz. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const work = useOptionalWork();
  const connectivityLost = work?.connectivityLost ?? false;
  const [toast, setToast] = useState<(Toast & { id: number }) | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const seq = useRef(0);
  const show = useCallback(
    (next: Toast) => {
      if (next.tone === "error" && connectivityLost && isConnectivityToast(next.text)) return;
      seq.current += 1;
      setToast({ ...next, id: seq.current });
    },
    [connectivityLost],
  );
  useEffect(() => {
    clearTimeout(timer.current);
    if (toast) timer.current = setTimeout(() => setToast(current => (current?.id === toast.id ? null : current)), 8000);
    return () => clearTimeout(timer.current);
  }, [toast]);
  const visibleToast =
    toast && toast.tone === "error" && connectivityLost && isConnectivityToast(toast.text) ? null : toast;
  return (
    <ToastContext value={show}>
      {children}
      <div className="toast-region" role={visibleToast?.tone === "error" ? "alert" : "status"}>
        {visibleToast && (
          <div className={`toast${visibleToast.tone === "error" ? " error" : ""}`} key={visibleToast.id}>
            <span>{visibleToast.text}</span>
            {visibleToast.action && (
              <button
                type="button"
                onClick={() => {
                  const run = visibleToast.action!.run;
                  setToast(null);
                  void run();
                }}
              >
                {visibleToast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext>
  );
}
export function useToast() {
  return useContext(ToastContext);
}
