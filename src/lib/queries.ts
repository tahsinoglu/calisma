import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, type Board, type Member, type Project, type Role } from "./supabase";
import { useWsId } from "./workspace";

const BOARD_COLUMNS = "id, project_id, workspace_id, name, position, archived_at, updated_at";

async function check<T = unknown>(p: PromiseLike<{ data: unknown; error: unknown }>): Promise<T> {
  const { data, error } = await p;
  if (error) throw error;
  return data as T;
}

// Anahtarların ilk parçası türdür; ikincisi ekip kimliği (ekip değişince ayrı önbellek).
// invalidateQueries({ queryKey: qk.x }) tüm ekiplerdekini yeniler.
export const qk = {
  projects: ["projects"] as const,
  boards: ["boards"] as const,
  members: ["members"] as const,
  invites: ["invites"] as const,
  projectMembers: ["projectMembers"] as const,
};

export function useProjects() {
  const ws = useWsId();
  return useQuery({
    queryKey: [...qk.projects, ws],
    queryFn: () =>
      check<Project[]>(
        supabase
          .from("projects")
          .select("id, name, position, archived_at, icon, color, claude_target")
          .eq("workspace_id", ws)
          .order("position"),
      ),
  });
}

export function useBoards() {
  const ws = useWsId();
  return useQuery({
    queryKey: [...qk.boards, ws],
    queryFn: () =>
      check<Board[]>(
        supabase.from("boards").select(BOARD_COLUMNS).eq("workspace_id", ws).order("position"),
      ),
  });
}

interface MemberRow {
  user_id: string;
  role: Role;
  created_at: string;
  profile: { email: string; display_name: string } | null;
}

export function useMembers() {
  const ws = useWsId();
  return useQuery({
    queryKey: [...qk.members, ws],
    queryFn: async () => {
      const rows = await check<MemberRow[]>(
        supabase
          .from("workspace_members")
          .select("user_id, role, created_at, profile:profiles(email, display_name)")
          .eq("workspace_id", ws)
          .order("created_at"),
      );
      return rows.map(
        (r): Member => ({
          user_id: r.user_id,
          role: r.role,
          created_at: r.created_at,
          email: r.profile?.email ?? "",
          display_name: r.profile?.display_name ?? "",
        }),
      );
    },
    staleTime: 60_000,
  });
}

export function useInvites() {
  const ws = useWsId();
  return useQuery({
    queryKey: [...qk.invites, ws],
    queryFn: () =>
      check<{ email: string; created_at: string; project_ids: string[] }[]>(
        supabase
          .from("workspace_invites")
          .select("email, created_at, project_ids")
          .eq("workspace_id", ws)
          .order("created_at"),
      ),
  });
}

/** Projeye eklenmiş kişiler (yöneticiler ayrıca tüm projeleri görür). */
export function useProjectMembers(projectId: string | undefined) {
  return useQuery({
    queryKey: [...qk.projectMembers, projectId],
    enabled: !!projectId,
    queryFn: async () => {
      const rows = await check<{ user_id: string }[]>(
        supabase.from("project_members").select("user_id").eq("project_id", projectId!),
      );
      return new Set(rows.map((r) => r.user_id));
    },
  });
}

/** Proje/tahta listelerini değiştiren işlemler. Hepsi bitince listeler yenilenir. */
export function useTreeMutations() {
  const qc = useQueryClient();
  const ws = useWsId();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: qk.projects });
    qc.invalidateQueries({ queryKey: qk.boards });
  };
  const m = <A, R>(fn: (a: A) => Promise<R>) =>
    // eslint-disable-next-line react-hooks/rules-of-hooks
    useMutation({ mutationFn: fn, onSettled: refresh });

  return {
    createProject: m(async (name: string) =>
      check<{ id: string }>(supabase.from("projects").insert({ name, workspace_id: ws }).select("id").single()),
    ),
    renameProject: m(({ id, name }: { id: string; name: string }) =>
      check(supabase.from("projects").update({ name }).eq("id", id)),
    ),
    setProjectIcon: m(({ id, icon, color }: { id: string; icon: string | null; color: string | null }) =>
      check(supabase.from("projects").update({ icon, color }).eq("id", id)),
    ),
    setProjectClaudeTarget: m(({ id, target }: { id: string; target: string | null }) =>
      check(supabase.from("projects").update({ claude_target: target }).eq("id", id)),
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
