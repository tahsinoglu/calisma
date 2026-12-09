import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, type Board, type Member, type Project } from "./supabase";

const BOARD_COLUMNS = "id, project_id, name, position, archived_at, updated_at";

async function check<T = unknown>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

export const qk = {
  projects: ["projects"] as const,
  boards: ["boards"] as const,
  members: ["members"] as const,
  invites: ["invites"] as const,
};

export function useProjects() {
  return useQuery({
    queryKey: qk.projects,
    queryFn: () =>
      check<Project[]>(
        supabase.from("projects").select("id, name, position, archived_at").order("position"),
      ),
  });
}

export function useBoards() {
  return useQuery({
    queryKey: qk.boards,
    queryFn: () =>
      check<Board[]>(supabase.from("boards").select(BOARD_COLUMNS).order("position")),
  });
}

export function useMembers() {
  return useQuery({
    queryKey: qk.members,
    queryFn: () =>
      check<Member[]>(supabase.from("members").select("*").order("created_at")),
    staleTime: 60_000,
  });
}

export function useInvites() {
  return useQuery({
    queryKey: qk.invites,
    queryFn: () =>
      check<{ email: string; created_at: string }[]>(
        supabase.from("invites").select("email, created_at").order("created_at"),
      ),
  });
}

/** Proje/tahta listelerini değiştiren işlemler. Hepsi bitince listeler yenilenir. */
export function useTreeMutations() {
  const qc = useQueryClient();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.projects });
    qc.invalidateQueries({ queryKey: qk.boards });
  };
  const m = <A, R>(fn: (a: A) => Promise<R>) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({ mutationFn: fn, onSettled: refresh });

  return {
    createProject: m(async (name: string) =>
      check<{ id: string }>(supabase.from("projects").insert({ name }).select("id").single()),
    ),
    renameProject: m(({ id, name }: { id: string; name: string }) =>
      check(supabase.from("projects").update({ name }).eq("id", id)),
    ),
    archiveProject: m(({ id, archived }: { id: string; archived: boolean }) =>
      check(
        supabase
          .from("projects")
          .update({ archived_at: archived ? new Date().toISOString() : null })
          .eq("id", id),
      ),
    ),
    deleteProject: m((id: string) => check(supabase.from("projects").delete().eq("id", id))),

    createBoard: m(async ({ projectId, name }: { projectId: string; name: string }) =>
      check<{ id: string }>(
        supabase.from("boards").insert({ project_id: projectId, name }).select("id").single(),
      ),
    ),
    renameBoard: m(({ id, name }: { id: string; name: string }) =>
      check(supabase.from("boards").update({ name }).eq("id", id)),
    ),
    moveBoard: m(({ id, projectId }: { id: string; projectId: string }) =>
      check(
        supabase
          .from("boards")
          .update({ project_id: projectId, position: Date.now() / 1000 })
          .eq("id", id),
      ),
    ),
    duplicateBoard: m(async (id: string) =>
      check<string>(supabase.rpc("duplicate_board", { p_board_id: id })),
    ),
    archiveBoard: m(({ id, archived }: { id: string; archived: boolean }) =>
      check(
        supabase
          .from("boards")
          .update({ archived_at: archived ? new Date().toISOString() : null })
          .eq("id", id),
      ),
    ),
    deleteBoard: m((id: string) => check(supabase.from("boards").delete().eq("id", id))),
  };
}
