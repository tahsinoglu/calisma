import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Excalidraw diyalog görünümünde modal. Esc ile kapanır. */
export function Dialog({
  title,
  children,
  onClose,
  width = 420,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  width?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  // iPhone: "Kişiyi Otomatik Doldur" çıkmasın; klavye açılınca pencere görünür alanda kalsın
  useEffect(() => {
    box.current
      ?.querySelectorAll<HTMLInputElement>("input:not([type]), input[type=text], input[type=search]")
      .forEach((el) => {
        if (!el.getAttribute("autocomplete")) el.setAttribute("autocomplete", "off");
        el.setAttribute("data-1p-ignore", "");
      });
    const vv = window.visualViewport;
    if (!vv) return;
    const fit = () => document.documentElement.style.setProperty("--vvh", `${vv.height}px`);
    fit();
    vv.addEventListener("resize", fit);
    return () => {
      vv.removeEventListener("resize", fit);
      document.documentElement.style.removeProperty("--vvh");
    };
  }, []);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return createPortal(
    <div className="et-dialog__backdrop" data-prevent-outside-click onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={box} className="et-dialog" role="dialog" aria-modal="true" aria-label={title} style={{ maxWidth: width }}>
        <h2 className="et-dialog__title">{title}</h2>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel = "Sil",
  danger = true,
  onConfirm,
  onClose,
}: {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="et-dialog__body">{message}</div>
      <div className="et-dialog__actions">
        <button className="et-btn" onClick={onClose}>
          Vazgeç
        </button>
        <button
          ref={ref}
          className={"et-btn " + (danger ? "et-btn--danger" : "et-btn--primary")}
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}

export function PromptDialog({
  title,
  label,
  initial = "",
  confirmLabel = "Kaydet",
  onSubmit,
  onClose,
}: {
  title: string;
  label?: string;
  initial?: string;
  confirmLabel?: string;
  onSubmit: (value: string) => void;
  onClose: () => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const v = value.trim();
    if (!v) return;
    onSubmit(v);
    onClose();
  };
  return (
    <Dialog title={title} onClose={onClose}>
      <form onSubmit={submit}>
        {label && <div className="et-field__label">{label}</div>}
        <input
          ref={ref}
          aria-label={label ?? title}
          autoComplete="off"
          name="et-baslik"
          className="et-input"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          maxLength={120}
        />
        <div className="et-dialog__actions">
          <button type="button" className="et-btn" onClick={onClose}>
            Vazgeç
          </button>
          <button type="submit" className="et-btn et-btn--primary" disabled={!value.trim()}>
            {confirmLabel}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
