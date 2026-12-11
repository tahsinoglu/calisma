import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement } from "@excalidraw/element/types";
import { createContext, useContext } from "react";

export interface BoardCtx {
  boardId: string;
  /** Tahtanın projesi (yüklenmediyse null) */
  projectId: string | null;
  api: ExcalidrawImperativeAPI | null;
  /** Tuvalde seçili öğe (grup seçiliyse içindeki görsel tercih edilir) */
  selectedElementId: string | null;
  /** Öğeye kaydır ve seç. Öğe yoksa false döner. */
  focusElement: (elementId: string) => boolean;
  /** Öğenin kısa tanımı: "Görsel", "Metin: ...", "Dikdörtgen" */
  describeElement: (elementId: string) => string | null;
}

export const BoardContext = createContext<BoardCtx | null>(null);

export function useBoard(): BoardCtx {
  const ctx = useContext(BoardContext);
  if (!ctx) throw new Error("BoardContext yok");
  return ctx;
}

const TYPE_LABEL: Record<string, string> = {
  image: "Görsel",
  text: "Metin",
  rectangle: "Dikdörtgen",
  diamond: "Eşkenar dörtgen",
  ellipse: "Elips",
  arrow: "Ok",
  line: "Çizgi",
  freedraw: "Çizim",
  frame: "Çerçeve",
  magicframe: "Çerçeve",
  embeddable: "Gömülü içerik",
  iframe: "Gömülü içerik",
};

export function describe(el: ExcalidrawElement | undefined): string | null {
  if (!el || el.isDeleted) return null;
  const label = TYPE_LABEL[el.type] ?? "Öğe";
  if (el.type === "text") {
    const t = (el as { text: string }).text.trim().replace(/\s+/g, " ");
    return `${label}: ${t.length > 40 ? t.slice(0, 40) + "…" : t}`;
  }
  if (el.type === "frame" || el.type === "magicframe") {
    const name = (el as { name: string | null }).name;
    return name ? `${label}: ${name}` : label;
  }
  return label;
}

/** Seçimden bağlanacak öğeyi seç: tercihen görsel, yoksa ilk öğe */
export function pickSelected(
  selectedIds: Record<string, true | boolean>,
  elements: readonly ExcalidrawElement[],
): string | null {
  const ids = Object.keys(selectedIds).filter((id) => selectedIds[id]);
  if (!ids.length) return null;
  const sel = elements.filter((el) => ids.includes(el.id) && !el.isDeleted);
  return (sel.find((el) => el.type === "image") ?? sel.find((el) => el.type === "frame") ?? sel[0])?.id ?? null;
}
