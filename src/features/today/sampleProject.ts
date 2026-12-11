import { supabase } from "../../lib/supabase";
import { todayStr } from "../../lib/notesTasks";

export const SAMPLE_PROJECT_NAME = "Örnek proje";

async function check<T>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

/** Tahtaya konacak karşılama öğeleri (Excalidraw iskeletinden üretilir) */
async function welcomeElements() {
  const { convertToExcalidrawElements } = await import("@excalidraw/excalidraw");
  return convertToExcalidrawElements([
    { type: "text", x: 0, y: 0, text: "Örnek tahta 👋", fontSize: 32 },
    {
      type: "rectangle",
      x: 0,
      y: 70,
      width: 290,
      height: 150,
      backgroundColor: "#fff3bf",
      fillStyle: "solid",
      strokeColor: "#f08c00",
      roundness: { type: 3 },
      label: { text: "1. Ekran görüntüsünü kopyala,\ntahtaya tıkla ve yapıştır\n(Ctrl/Cmd + V)", fontSize: 18 },
    },
    {
      type: "rectangle",
      x: 320,
      y: 70,
      width: 290,
      height: 150,
      backgroundColor: "#d0ebff",
      fillStyle: "solid",
      strokeColor: "#1971c2",
      roundness: { type: 3 },
      label: { text: "2. Görev eklemek için\nG'ye bas ya da\n\"+ Görev\" düğmesine dokun", fontSize: 18 },
    },
    {
      type: "rectangle",
      x: 640,
      y: 70,
      width: 290,
      height: 150,
      backgroundColor: "#d3f9d8",
      fillStyle: "solid",
      strokeColor: "#2f9e44",
      roundness: { type: 3 },
      label: { text: "3. Projeyi ekibinle paylaş:\nsol menüde proje → …\n→ Paylaş", fontSize: 18 },
    },
  ]);
}

/**
 * Örnek proje: bir tahta (karşılama notlarıyla) ve birkaç öğretici görev.
 * Kullanıcı kurcalayarak öğrenir, işi bitince projeyi silebilir.
 */
export async function createSampleProject(ws: string, me: string): Promise<{ projectId: string; boardId: string }> {
  const project = await check<{ id: string }>(
    supabase.from("projects").insert({ name: SAMPLE_PROJECT_NAME, workspace_id: ws }).select("id").single(),
  );
  const board = await check<{ id: string }>(
    supabase.from("boards").insert({ project_id: project.id, name: "Tahta 1" }).select("id").single(),
  );
  try {
    const elements = await welcomeElements();
    await check(supabase.rpc("save_board", { p_board_id: board.id, p_scene: { elements }, p_base_version: 0 }));
  } catch {
    /* tahta boş kalsa da olur */
  }
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  tomorrow.setHours(18, 0, 0, 0);
  const base = { workspace_id: ws, project_id: project.id, assignee_id: me };
  const tasks = await check<{ id: string; title: string }[]>(
    supabase
      .from("tasks")
      .insert([
        { ...base, title: "Bu görevi bitir: soldaki daireye dokun" },
        { ...base, title: "Odak modunu dene: ▷ düğmesine bas" },
        { ...base, title: "Telefonda bir görevi sağa kaydır (bitti) ya da sola kaydır (Bugün)" },
        { ...base, title: "Tahtaya bir ekran görüntüsü yapıştır", board_id: board.id, due_at: tomorrow.toISOString() },
        { ...base, title: "Hızlı ekle: “yarın sunum #Örnek proje” yazıp Enter'a bas" },
      ])
      .select("id, title"),
  );
  // ilk ikisi Bugün listesine
  await supabase.from("my_day").upsert(
    tasks.slice(0, 2).map((t, i) => ({ task_id: t.id, day: todayStr(), position: Date.now() / 1000 + i })),
    { onConflict: "user_id,task_id" },
  );
  return { projectId: project.id, boardId: board.id };
}
