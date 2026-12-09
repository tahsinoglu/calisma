// Tahta görselleri: sahne JSON'una gömülmez; Supabase Storage'da tutulur.
// Excalidraw dosya kimliği içerik özetidir (SHA-1), bu yüzden aynı görsel bir kez yüklenir.
import type { BinaryFileData, BinaryFiles, DataURL } from "@excalidraw/excalidraw/types";
import type { ExcalidrawElement, FileId } from "@excalidraw/element/types";
import { supabase } from "../../lib/supabase";

export const BUCKET = "board-files";
const CACHE_NAME = "et-board-files-v1";

const isImageWithFile = (el: ExcalidrawElement): el is ExcalidrawElement & { fileId: FileId } =>
  el.type === "image" && !el.isDeleted && !!(el as { fileId?: FileId | null }).fileId;

/** Sahnedeki (silinmemiş) görsellerin dosya kimlikleri */
export function referencedFileIds(elements: readonly ExcalidrawElement[]): Set<string> {
  const ids = new Set<string>();
  for (const el of elements) if (isImageWithFile(el)) ids.add(el.fileId);
  return ids;
}

function dataURLToBlob(dataURL: string): Blob {
  const [head, data] = dataURL.split(",");
  const mime = head.match(/data:([^;]+)/)?.[1] ?? "application/octet-stream";
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function blobToDataURL(blob: Blob): Promise<DataURL> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as DataURL);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

const cacheUrl = (fileId: string) => `/__et_files/${fileId}`;

async function cacheGet(fileId: string): Promise<Blob | null> {
  if (!("caches" in window)) return null;
  try {
    const c = await caches.open(CACHE_NAME);
    const res = await c.match(cacheUrl(fileId));
    return res ? await res.blob() : null;
  } catch {
    return null;
  }
}

async function cachePut(fileId: string, blob: Blob) {
  if (!("caches" in window)) return;
  try {
    const c = await caches.open(CACHE_NAME);
    await c.put(cacheUrl(fileId), new Response(blob, { headers: { "Content-Type": blob.type } }));
  } catch {
    /* önbellek isteğe bağlı */
  }
}

/**
 * Tahta için kayıtlı görselleri getirir (önce tarayıcı önbelleği, sonra Storage).
 * `skip` içindeki kimlikler atlanır (zaten yüklü olanlar).
 */
export async function loadBoardFiles(
  boardId: string,
  wanted: Set<string>,
  skip: Set<string> = new Set(),
): Promise<{ files: BinaryFileData[]; known: Set<string> }> {
  const { data, error } = await supabase
    .from("board_files")
    .select("file_id, storage_path, mime_type, created_at")
    .eq("board_id", boardId);
  if (error) throw error;
  const known = new Set<string>((data ?? []).map((r) => r.file_id));
  const rows = (data ?? []).filter((r) => wanted.has(r.file_id) && !skip.has(r.file_id));
  const files = await Promise.all(
    rows.map(async (r): Promise<BinaryFileData | null> => {
      let blob = await cacheGet(r.file_id);
      if (!blob) {
        const dl = await supabase.storage.from(BUCKET).download(r.storage_path);
        if (dl.error || !dl.data) {
          console.warn("Görsel indirilemedi", r.file_id, dl.error);
          return null;
        }
        blob = dl.data;
        cachePut(r.file_id, blob);
      }
      return {
        id: r.file_id as FileId,
        mimeType: (r.mime_type || blob.type) as BinaryFileData["mimeType"],
        dataURL: await blobToDataURL(blob),
        created: new Date(r.created_at).getTime(),
      };
    }),
  );
  return { files: files.filter((f): f is BinaryFileData => !!f), known };
}

/**
 * Sahnedeki görsellerden Storage'a henüz yüklenmemiş olanları yükler ve
 * board_files kaydını ekler. `known` güncellenir.
 */
export async function uploadMissingFiles(
  boardId: string,
  elements: readonly ExcalidrawElement[],
  files: BinaryFiles,
  known: Set<string>,
): Promise<void> {
  const missing = [...referencedFileIds(elements)].filter((id) => !known.has(id) && files[id]);
  for (const id of missing) {
    const file = files[id];
    const blob = dataURLToBlob(file.dataURL);
    const ext = file.mimeType.split("/")[1]?.replace("svg+xml", "svg") ?? "bin";
    const path = `${id}.${ext}`;
    const up = await supabase.storage
      .from(BUCKET)
      .upload(path, blob, { contentType: file.mimeType, upsert: false, cacheControl: "31536000" });
    // Aynı içerik başka tahtada zaten yüklüyse (409) sorun değil
    if (up.error && !/exists|duplicate|409/i.test(up.error.message)) throw up.error;
    const { error } = await supabase
      .from("board_files")
      .upsert(
        { board_id: boardId, file_id: id, storage_path: path, mime_type: file.mimeType },
        { onConflict: "board_id,file_id", ignoreDuplicates: true },
      );
    if (error) throw error;
    known.add(id);
    cachePut(id, blob);
  }
}
