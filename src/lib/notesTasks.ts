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
  element_id: string | null;
  completed_at: string | null;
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
          .order("due_at", { ascending: true, nullsFirst: false })
          .order("created_at"),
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

export type TaskInput = Partial<Omit<Task, "id" | "created_at" | "updated_at" | "completed_at" | "created_by" | "reminded_at">>;

export function useTaskMutations() {
  const qc = useQueryClient();
  const ws = useWsId();
  const done = () => qc.invalidateQueries({ queryKey: ["tasks"] });
  return {
    create: useMutation({
      mutationFn: (t: TaskInput & { title: string }) =>
        check<Task>(supabase.from("tasks").insert({ ...t, workspace_id: ws }).select("*").single()),
      onSuccess: (task) => qc.setQueryData<Task[]>(["tasks", ws], (old) => [...(old ?? []), task]),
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
