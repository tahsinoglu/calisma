import { useSyncExternalStore } from "react";

export interface Toast {
  id: number;
  text: string;
  kind: "info" | "error" | "warning";
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Ekranın altında kısa bilgi/uyarı gösterir. */
export function toast(text: string, kind: Toast["kind"] = "info", ms = 4000) {
  const t = { id: nextId++, text, kind };
  toasts = [...toasts, t];
  emit();
  window.setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    emit();
  }, ms);
}

export function Toaster() {
  const list = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => toasts,
  );
  return (
    <div className="et-toasts" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} className={"et-toast is-" + t.kind}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
