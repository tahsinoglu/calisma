import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";
import { useWsId } from "./workspace";

export interface Note {
  id: string;
  board_id: string;
  title: string;
  body: string;
  element_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type TaskStatus = "todo" | "doing" | "done";
export const STATUS_LABEL: Record<TaskStatus, string> = {
  todo: "Yapılacak",
  doing: "Yapılıyor",
  done: "Bitti",
};

export interface Task {
  id: string;
  title: string;
  description: string;
  assignee_id: string | null;
  due_at: string | null;
  remind_at: string | null;
  reminded_at: string | null;
  status: TaskStatus;
  board_id: string | null;
  project_id: string | null;
  element_id: string | null;
  completed_at: string | null;
  focus_seconds: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

async function check<T>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

// Küçük ekip: tüm notlar ve görevler tek seferde gelir (arama ve listeler için)
export function useNotes() {
  const ws = useWsId();
  return useQuery({
    queryKey: ["notes", ws],
    queryFn: () =>
      check<Note[]>(supabase.from("notes").select("*").eq("workspace_id", ws).order("created_at")),
  });
}

export function useTasks() {
  const ws = useWsId();
  return useQuery({
    queryKey: ["tasks", ws],
    queryFn: () =>
      check<Task[]>(
        supabase
          .from("tasks")
          .select("*")
          .eq("workspace_id", ws)
          // en son eklenen en üstte (tarih grupları kendi içinde son tarihe göre sıralanır)
          .order("created_at", { ascending: false }),
      ),
  });
}

export function useNoteMutations() {
  const qc = useQueryClient();
  const ws = useWsId();
  const done = () => qc.invalidateQueries({ queryKey: ["notes"] });
  return {
    create: useMutation({
      mutationFn: (n: Pick<Note, "board_id" | "title" | "body" | "element_id">) =>
        check<Note>(supabase.from("notes").insert(n).select("*").single()),
      onSuccess: (note) => qc.setQueryData<Note[]>(["notes", ws], (old) => [...(old ?? []), note]),
      onSettled: done,
    }),
    update: useMutation({
      mutationFn: ({ id, ...patch }: Partial<Note> & { id: string }) =>
        check(supabase.from("notes").update(patch).eq("id", id)),
      onMutate: ({ id, ...patch }) =>
        qc.setQueryData<Note[]>(["notes", ws], (old) => old?.map((n) => (n.id === id ? { ...n, ...patch } : n))),
      onSettled: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => check(supabase.from("notes").delete().eq("id", id)),
      onMutate: (id) => qc.setQueryData<Note[]>(["notes", ws], (old) => old?.filter((n) => n.id !== id)),
      onSettled: done,
    }),
  };
}

export type TaskInput = Partial<
  Omit<Task, "id" | "created_at" | "updated_at" | "completed_at" | "created_by" | "reminded_at" | "focus_seconds">
>;

// Yeni eklenen görevler: satır ilk kez çizilirken "düşme" animasyonu oynar
const newTasks = new Set<string>();
export const markNewTask = (id: string) => {
  newTasks.add(id);
  setTimeout(() => newTasks.delete(id), 3000);
};
export const consumeNewTask = (id: string) => newTasks.delete(id);

export function useTaskMutations() {
  const qc = useQueryClient();
  const ws = useWsId();
  const done = () => qc.invalidateQueries({ queryKey: ["tasks"] });
  return {
    create: useMutation({
      mutationFn: (t: TaskInput & { title: string }) =>
        check<Task>(supabase.from("tasks").insert({ ...t, workspace_id: ws }).select("*").single()),
      onSuccess: (task) => {
        markNewTask(task.id);
        qc.setQueryData<Task[]>(["tasks", ws], (old) => [task, ...(old ?? [])]);
      },
      onSettled: done,
    }),
    update: useMutation({
      mutationFn: ({ id, ...patch }: TaskInput & { id: string }) =>
        check(supabase.from("tasks").update(patch).eq("id", id)),
      onMutate: ({ id, ...patch }) =>
        qc.setQueryData<Task[]>(["tasks", ws], (old) => old?.map((t) => (t.id === id ? { ...t, ...patch } : t))),
      onSettled: done,
    }),
    remove: useMutation({
      mutationFn: (id: string) => check(supabase.from("tasks").delete().eq("id", id)),
      onMutate: (id) => qc.setQueryData<Task[]>(["tasks", ws], (old) => old?.filter((t) => t.id !== id)),
      onSettled: done,
    }),
  };
}

// ───────────── Bugün (kişisel liste) ─────────────
export interface MyDayItem {
  task_id: string;
  day: string;
  position: number;
}

/** Yerel tarih (YYYY-AA-GG) */
export const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/** Bugün listemdeki görevler (yalnız bugünün tarihi) */
export function useMyDay() {
  return useQuery({
    queryKey: ["myDay", todayStr()],
    queryFn: () =>
      check<MyDayItem[]>(
        supabase.from("my_day").select("task_id, day, position").eq("day", todayStr()).order("position", { ascending: false }),
      ),
  });
}

export function useMyDayMutations() {
  const qc = useQueryClient();
  const key = ["myDay", todayStr()];
  const done = () => qc.invalidateQueries({ queryKey: ["myDay"] });
  return {
    add: useMutation({
      mutationFn: (taskId: string) =>
        check(
          supabase
            .from("my_day")
            .upsert({ task_id: taskId, day: todayStr(), position: Date.now() / 1000 }, { onConflict: "user_id,task_id" }),
        ),
      onMutate: (taskId) =>
        qc.setQueryData<MyDayItem[]>(key, (old) => [
          { task_id: taskId, day: todayStr(), position: Date.now() / 1000 },
          ...(old ?? []).filter((i) => i.task_id !== taskId),
        ]),
      onSettled: done,
    }),
    remove: useMutation({
      mutationFn: (taskId: string) => check(supabase.from("my_day").delete().eq("task_id", taskId)),
      onMutate: (taskId) => qc.setQueryData<MyDayItem[]>(key, (old) => old?.filter((i) => i.task_id !== taskId)),
      onSettled: done,
    }),
  };
}

/** Önceki günlerden Bugün listesinde kalmış kayıtlar ("Dünden kalanlar") */
export function useMyDayPast() {
  return useQuery({
    queryKey: ["myDay", "past", todayStr()],
    queryFn: () =>
      check<MyDayItem[]>(
        supabase.from("my_day").select("task_id, day, position").lt("day", todayStr()).order("position"),
      ),
  });
}

/** Birden çok görevi bugüne taşı ya da eski kayıtları temizle */
export function useMyDayBulk() {
  const qc = useQueryClient();
  const done = () => qc.invalidateQueries({ queryKey: ["myDay"] });
  return {
    carry: useMutation({
      mutationFn: (ids: string[]) =>
        check(
          supabase.from("my_day").upsert(
            ids.map((task_id, i) => ({ task_id, day: todayStr(), position: Date.now() / 1000 + i })),
            { onConflict: "user_id,task_id" },
          ),
        ),
      onSettled: done,
    }),
    clear: useMutation({
      mutationFn: (ids: string[]) => check(supabase.from("my_day").delete().in("task_id", ids).lt("day", todayStr())),
      onSettled: done,
    }),
  };
}

// ───────────── Odak süresi ─────────────
// Görev başına toplam süre veritabanında (focus_seconds); günlük toplam bu cihazda tutulur (gün/hafta özeti için).
const FOCUS_LOG_KEY = "et.focusLog";
function readFocusLog(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(FOCUS_LOG_KEY) || "{}");
  } catch {
    return {};
  }
}
/** Verilen günlerde (YYYY-AA-GG) bu cihazda odaklanılan toplam saniye */
export function focusSecondsOn(days: string[]): number {
  const log = readFocusLog();
  return days.reduce((sum, d) => sum + (log[d] ?? 0), 0);
}

export async function addFocusTime(taskId: string, seconds: number) {
  if (seconds < 5) return;
  const log = readFocusLog();
  const day = todayStr();
  log[day] = (log[day] ?? 0) + Math.round(seconds);
  // 60 günden eskiyi at
  const cutoff = new Date(Date.now() - 60 * 86_400_000).toISOString().slice(0, 10);
  for (const k of Object.keys(log)) if (k < cutoff) delete log[k];
  localStorage.setItem(FOCUS_LOG_KEY, JSON.stringify(log));
  await supabase.rpc("add_focus_time", { p_task: taskId, p_seconds: Math.round(seconds) });
}
