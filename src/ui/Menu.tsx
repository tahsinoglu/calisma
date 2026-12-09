import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export interface MenuItem {
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  danger?: boolean;
  /** Alt menü (ör. "Taşı" → proje listesi) */
  children?: MenuItem[];
  disabled?: boolean;
}

/**
 * Excalidraw açılır menüsü görünümünde basit menü. `anchor` öğesinin altında açılır.
 * Klavye: ↑ ↓ ile gezin, Enter seç, Esc kapat.
 */
export function Menu({
  anchor,
  items,
  onClose,
}: {
  anchor: HTMLElement;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0 });
  const [sub, setSub] = useState<MenuItem[] | null>(null);
  const list = sub ?? items;

  useLayoutEffect(() => {
    const r = anchor.getBoundingClientRect();
    const el = ref.current;
    const w = el?.offsetWidth ?? 220;
    const h = el?.offsetHeight ?? 200;
    let left = r.left;
    let top = r.bottom + 4;
    if (left + w > window.innerWidth - 8) left = window.innerWidth - w - 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    setPos({ top, left: Math.max(8, left) });
  }, [anchor, list]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (sub) setSub(null);
        else onClose();
      }
    };
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey, true);
    ref.current?.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [anchor, onClose, sub]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const btns = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? []);
    const i = btns.indexOf(document.activeElement as HTMLButtonElement);
    const next = e.key === "ArrowDown" ? (i + 1) % btns.length : (i - 1 + btns.length) % btns.length;
    btns[next]?.focus();
  };

  return createPortal(
    <div
      ref={ref}
      className="et-menu"
      data-prevent-outside-click
      role="menu"
      style={{ top: pos.top, left: pos.left }}
      onKeyDown={onKeyDown}
    >
      {sub && (
        <button className="et-menu__item et-menu__back" onClick={() => setSub(null)}>
          ‹ Geri
        </button>
      )}
      {list.map((it, i) => (
        <button
          key={i}
          role="menuitem"
          className={"et-menu__item" + (it.danger ? " is-danger" : "")}
          disabled={it.disabled}
          onClick={() => {
            if (it.children) {
              setSub(it.children);
              return;
            }
            onClose();
            it.onSelect();
          }}
        >
          {it.icon && <span className="et-menu__icon">{it.icon}</span>}
          <span className="et-menu__label">{it.label}</span>
          {it.children && <span className="et-menu__chevron">›</span>}
        </button>
      ))}
    </div>,
    document.body,
  );
}

/** Menüyü açan düğme için küçük yardımcı. */
export function useMenu() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return {
    anchor,
    open: (el: HTMLElement) => setAnchor(el),
    close: () => setAnchor(null),
  };
}
