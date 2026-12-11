// "Claude için dışa aktar": tahtanın PNG'si, çerçeve başına PNG, orijinal görseller
// ve hangi notun hangi görsele ait olduğunu anlatan notlar.md — tek bir .zip içinde.
import { exportScene } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI, BinaryFiles } from "@excalidraw/excalidraw/types";
import type {
  ExcalidrawElement,
  ExcalidrawFrameLikeElement,
  ExcalidrawImageElement,
  ExcalidrawTextElement,
  NonDeleted,
  NonDeletedExcalidrawElement,
} from "@excalidraw/element/types";
import { zipSync, strToU8 } from "fflate";
import type { Member } from "../../lib/supabase";
import { STATUS_LABEL, type Note, type Task } from "../../lib/notesTasks";
import { describe } from "../boards/boardContext";

export interface ExportInput {
  api: ExcalidrawImperativeAPI;
  boardId: string;
  boardName: string;
  projectName: string | null;
  notes: Note[];
  tasks: Task[];
  members: Member[];
  /** Claude'a gönderirken seçilenler (indirmede hepsi dahil) */
  opts?: PackageOptions;
}

export interface PackageOptions {
  notes: boolean;
  tasks: "all" | "open" | "none";
  /** "Tamamlandı" işaretli görselleri (ve notlarını) atla */
  skipDone: boolean;
  /** Görev kimliklerini yaz (Claude bitirdiğinde işaretleyebilsin) */
  ids?: boolean;
  /** Claude'a eklenen açıklama */
  message?: string;
}

/** Tamamlandı işaretli görseller ve aynı gruptaki yazıları çıkarılmış öğe listesi */
function sceneFor(input: ExportInput): readonly NonDeletedExcalidrawElement[] {
  const all = input.api.getSceneElements();
  if (!input.opts?.skipDone) return all;
  const done = all.filter((el) => el.type === "image" && el.customData?.done);
  if (!done.length) return all;
  const ids = new Set(done.map((el) => el.id));
  const groups = new Set(done.flatMap((el) => el.groupIds.slice(-1)));
  return all.filter((el) => !ids.has(el.id) && !(el.type === "text" && el.groupIds.some((g) => groups.has(g))));
}

const MIME_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** Dosya adı için güvenli kısa ad (Türkçe harfler sadeleştirilir) */
export function slug(s: string, max = 40): string {
  const map: Record<string, string> = { ı: "i", İ: "i", ş: "s", Ş: "s", ğ: "g", Ğ: "g", ç: "c", Ç: "c", ö: "o", Ö: "o", ü: "u", Ü: "u" };
  const out = s
    .replace(/[ıİşŞğĞçÇöÖüÜ]/g, (c) => map[c])
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return out || "tahta";
}

const isFrame = (el: ExcalidrawElement): el is NonDeleted<ExcalidrawFrameLikeElement> =>
  el.type === "frame" || el.type === "magicframe";

/** Okuma sırası: yukarıdan aşağı, soldan sağa */
const byReadingOrder = (a: ExcalidrawElement, b: ExcalidrawElement) =>
  Math.abs(a.y - b.y) > 40 ? a.y - b.y : a.x - b.x;

function dataUrlToBytes(dataURL: string): Uint8Array {
  const comma = dataURL.indexOf(",");
  const meta = dataURL.slice(0, comma);
  const data = dataURL.slice(comma + 1);
  if (meta.includes(";base64")) {
    const bin = atob(data);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  return strToU8(decodeURIComponent(data));
}

const textOf = (el: ExcalidrawTextElement) => (el.originalText ?? el.text).trim();

interface Plan {
  images: { el: NonDeleted<ExcalidrawImageElement>; file: string | null; label: string }[];
  frames: { el: NonDeleted<ExcalidrawFrameLikeElement>; file: string; label: string }[];
  /** Görsele ait tuval yazısı (otomatik not kutusu ya da aynı gruptaki yazı) */
  imageText: Map<string, string[]>;
  usedTextIds: Set<string>;
}

function plan(elements: readonly NonDeletedExcalidrawElement[], files: BinaryFiles): Plan {
  const images = elements
    .filter((el): el is NonDeleted<ExcalidrawImageElement> => el.type === "image")
    .sort(byReadingOrder)
    .map((el, i) => {
      const f = el.fileId ? files[el.fileId] : undefined;
      const ext = f ? MIME_EXT[f.mimeType] ?? "png" : null;
      return { el, file: ext ? `gorseller/gorsel-${pad(i + 1)}.${ext}` : null, label: `Görsel ${i + 1}` };
    });

  const frames = elements
    .filter(isFrame)
    .sort(byReadingOrder)
    .map((el, i) => {
      const name = el.name?.trim() || `Çerçeve ${i + 1}`;
      return {
        el,
        file: `cerceveler/cerceve-${pad(i + 1)}-${slug(name, 30)}.png`,
        label: el.name?.trim() ? `Çerçeve ${i + 1}: ${name}` : name,
      };
    });

  // Bir grupta tek bir görsel varsa, o gruptaki yazılar o görselin notudur.
  const imagesByGroup = new Map<string, string[]>();
  for (const { el } of images)
    for (const g of el.groupIds) imagesByGroup.set(g, [...(imagesByGroup.get(g) ?? []), el.id]);

  const imageText = new Map<string, string[]>();
  const usedTextIds = new Set<string>();
  const texts = elements
    .filter((el): el is NonDeleted<ExcalidrawTextElement> => el.type === "text" && !el.containerId)
    .sort(byReadingOrder);
  for (const t of texts) {
    // en içteki gruptan başlayarak tek görselli grubu ara
    for (const g of t.groupIds) {
      const imgs = imagesByGroup.get(g);
      if (imgs?.length === 1) {
        const body = textOf(t);
        if (body) imageText.set(imgs[0], [...(imageText.get(imgs[0]) ?? []), body]);
        usedTextIds.add(t.id);
        break;
      }
    }
  }
  return { images, frames, imageText, usedTextIds };
}

function quote(text: string): string {
  return text
    .split("\n")
    .map((l) => (l ? `> ${l}` : ">"))
    .join("\n");
}

function fmtDate(iso: string | null) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
}

/** notlar.md içeriği. `withFiles` false ise (panoya kopyalama) dosya adları yazılmaz. */
export function buildMarkdown(input: ExportInput, withFiles: boolean): string {
  const { api, boardId, boardName, projectName } = input;
  const opts = input.opts;
  const elements = sceneFor(input);
  const files = api.getFiles();
  const p = plan(elements, files);
  const byId = new Map(elements.map((el) => [el.id, el] as const));
  const who = (id: string | null) => input.members.find((m) => m.user_id === id)?.display_name || null;

  const notes = input.notes
    .filter((n) => n.board_id === boardId && opts?.notes !== false)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
  const tasks = input.tasks
    .filter((t) => t.board_id === boardId)
    .filter((t) => (opts?.tasks === "none" ? false : opts?.tasks === "open" ? t.status !== "done" : true))
    .sort((a, b) => (a.status === "done" ? 1 : 0) - (b.status === "done" ? 1 : 0) || a.created_at.localeCompare(b.created_at));
  const usedNotes = new Set<string>();
  const usedTasks = new Set<string>();

  const noteMd = (n: Note) => {
    const meta = [who(n.created_by), fmtDate(n.created_at)].filter(Boolean).join(", ");
    const head = `- **${n.title.trim() || "Başlıksız not"}**${meta ? ` _(${meta})_` : ""}`;
    const body = n.body.trim();
    return body ? `${head}\n\n${body.split("\n").map((l) => (l ? "  " + l : "")).join("\n")}\n` : head;
  };
  const taskMd = (t: Task) => {
    const parts = [STATUS_LABEL[t.status]];
    const a = who(t.assignee_id);
    if (a) parts.push(`atanan: ${a}`);
    if (t.due_at) parts.push(`son tarih: ${fmtDate(t.due_at)}`);
    if (opts?.ids) parts.push(`id: \`${t.id}\``);
    let s = `- [${t.status === "done" ? "x" : " "}] **${t.title}** — ${parts.join(" · ")}`;
    if (t.description.trim()) s += `\n${t.description.trim().split("\n").map((l) => "  " + l).join("\n")}`;
    return s;
  };
  const linked = (elementId: string) => {
    const ns = notes.filter((n) => n.element_id === elementId);
    const ts = tasks.filter((t) => t.element_id === elementId);
    ns.forEach((n) => usedNotes.add(n.id));
    ts.forEach((t) => usedTasks.add(t.id));
    const out: string[] = [];
    if (ns.length) out.push("**Notlar:**\n\n" + ns.map(noteMd).join("\n"));
    if (ts.length) out.push("**Görevler:**\n\n" + ts.map(taskMd).join("\n"));
    return out;
  };
  const frameLabel = (frameId: string | null) => p.frames.find((f) => f.el.id === frameId)?.label;

  const L: string[] = [];
  L.push(`# ${projectName ? `${projectName} / ` : ""}${boardName}`);
  L.push("");
  L.push(`_musved'den dışa aktarıldı: ${fmtDate(new Date().toISOString())}_`);
  L.push("");
  if (opts?.message?.trim()) {
    L.push("## Claude'a not");
    L.push("");
    L.push(quote(opts.message.trim()));
    L.push("");
  }
  if (withFiles) {
    L.push("## Bu klasörde neler var");
    L.push("");
    L.push("- `tahta.png` — tahtanın tamamı.");
    if (p.frames.length) L.push("- `cerceveler/` — her çerçevenin ayrı görüntüsü.");
    if (p.images.some((i) => i.file)) L.push("- `gorseller/` — tahtaya yapıştırılan görsellerin orijinalleri.");
    L.push("- `notlar.md` — bu dosya: her görselin altındaki not, panelde ona bağlanan notlar ve görevler.");
    L.push("");
  }

  if (p.images.length) {
    L.push("## Görseller ve notları");
    L.push("");
    L.push("Görseller tahtadaki sırayla (yukarıdan aşağı, soldan sağa) numaralandı.");
    L.push("");
    for (const img of p.images) {
      L.push(`### ${img.label}${withFiles && img.file ? ` — \`${img.file}\`` : ""}`);
      L.push("");
      const fl = frameLabel(img.el.frameId);
      if (fl) L.push(`Bulunduğu çerçeve: ${fl}`, "");
      if (withFiles && !img.file) L.push("_(Görsel dosyası yüklenemediği için eklenmedi.)_", "");
      const t = p.imageText.get(img.el.id);
      if (t?.length) L.push("**Görselin altındaki not:**", "", quote(t.join("\n\n")), "");
      const extra = linked(img.el.id);
      if (extra.length) L.push(extra.join("\n\n"), "");
      if (!t?.length && !extra.length) L.push("_Not yok._", "");
    }
  }

  if (p.frames.length) {
    L.push("## Çerçeveler");
    L.push("");
    for (const f of p.frames) {
      L.push(`### ${f.label}${withFiles ? ` — \`${f.file}\`` : ""}`);
      L.push("");
      const inside = p.images.filter((i) => i.el.frameId === f.el.id).map((i) => i.label);
      if (inside.length) L.push(`İçindeki görseller: ${inside.join(", ")}`, "");
      const extra = linked(f.el.id);
      if (extra.length) L.push(extra.join("\n\n"), "");
    }
  }

  // Başka öğelere (şekil, yazı…) bağlı notlar ve görevler
  const otherIds = [
    ...new Set(
      [...notes, ...tasks]
        .map((x) => x.element_id)
        .filter((id): id is string => !!id && byId.has(id) && byId.get(id)!.type !== "image" && !isFrame(byId.get(id)!)),
    ),
  ];
  if (otherIds.length) {
    L.push("## Diğer öğelere bağlı notlar ve görevler");
    L.push("");
    for (const id of otherIds) {
      L.push(`### ${describe(byId.get(id)) ?? "Öğe"}`);
      L.push("");
      L.push(linked(id).join("\n\n"), "");
    }
  }

  const freeNotes = notes.filter((n) => !usedNotes.has(n.id));
  if (freeNotes.length) {
    L.push("## Tahtanın genel notları");
    L.push("");
    L.push(freeNotes.map(noteMd).join("\n"), "");
  }
  const freeTasks = tasks.filter((t) => !usedTasks.has(t.id));
  if (freeTasks.length) {
    L.push("## Tahtanın diğer görevleri");
    L.push("");
    L.push(freeTasks.map(taskMd).join("\n"), "");
  }

  const otherTexts = (
    elements.filter((el) => el.type === "text" && !p.usedTextIds.has(el.id)) as unknown as NonDeleted<ExcalidrawTextElement>[]
  )
    .sort(byReadingOrder)
    .map((t) => {
      const body = textOf(t);
      if (!body) return null;
      const container = t.containerId ? describe(byId.get(t.containerId)) : null;
      const fl = frameLabel(t.frameId);
      const where = [container ? `${container.split(":")[0]} içinde` : null, fl].filter(Boolean).join(", ");
      return `- ${body.replace(/\n+/g, " / ")}${where ? ` _(${where})_` : ""}`;
    })
    .filter(Boolean);
  if (otherTexts.length) {
    L.push("## Tuvaldeki diğer yazılar");
    L.push("");
    L.push(otherTexts.join("\n"), "");
  }

  if (!p.images.length && !p.frames.length && !notes.length && !tasks.length && !otherTexts.length)
    L.push("_Bu tahtada henüz içerik yok._", "");

  return L.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/** En uzun kenarı ~4000 px'i geçmeyen, en fazla 2x net PNG */
const scaleFor = (w: number, h: number) => Math.max(0.25, Math.min(2, 4000 / Math.max(w, h, 1)));

async function toPng(
  elements: readonly NonDeletedExcalidrawElement[],
  files: BinaryFiles,
  viewBackgroundColor: string,
  exportingFrame?: NonDeleted<ExcalidrawFrameLikeElement>,
): Promise<Uint8Array> {
  const blob = await exportScene({
    type: "png",
    data: {
      elements,
      appState: { viewBackgroundColor } as never,
      files,
    },
    config: {
      theme: "light",
      padding: 24,
      scale: scaleFor,
      exportingFrame: exportingFrame ?? null,
    },
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/** Zip'in baytlarını üretir (indirme ve Claude'a gönderme ortak) */
export async function buildZip(input: ExportInput): Promise<{ zip: Uint8Array; fileName: string; images: number; frames: number }> {
  const { api } = input;
  const elements = sceneFor(input);
  if (!elements.length && !input.notes.some((n) => n.board_id === input.boardId))
    throw new Error("Tahta boş");
  const files = api.getFiles();
  const bg = api.getAppState().viewBackgroundColor || "#ffffff";
  const p = plan(elements, files);
  const entries: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {};

  entries["notlar.md"] = strToU8(buildMarkdown(input, true));
  if (elements.length) entries["tahta.png"] = [await toPng(elements, files, bg), { level: 0 }];
  for (const f of p.frames) entries[f.file] = [await toPng(elements, files, bg, f.el), { level: 0 }];
  for (const img of p.images) {
    const data = img.el.fileId ? files[img.el.fileId]?.dataURL : null;
    if (img.file && data) entries[img.file] = [dataUrlToBytes(data), { level: 0 }];
  }

  const zip = zipSync(entries, { level: 6 });
  const fileName = `${slug(input.boardName)}-claude.zip`;
  return { zip, fileName, images: p.images.length, frames: p.frames.length };
}

/** Zip'i oluşturur ve indirir. */
export async function exportZip(input: ExportInput): Promise<{ fileName: string; images: number; frames: number }> {
  const { zip, fileName, images, frames } = await buildZip(input);
  const blob = new Blob([zip as BlobPart], { type: "application/zip" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return { fileName, images, frames };
}

export async function copyMarkdown(input: ExportInput): Promise<void> {
  await navigator.clipboard.writeText(buildMarkdown(input, false));
}
