import { useQuery } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { useAuth } from "./auth";
import { supabase, type Member, type Role, type Workspace } from "./supabase";

const WS_KEY = "et.workspace";

export interface MyWorkspace extends Workspace {
  role: Role;
}

interface WorkspaceState {
  /** Üyesi olunan ekipler */
  list: MyWorkspace[];
  /** Seçili ekip (en az bir ekip varken her zaman dolu) */
  current: MyWorkspace;
  select: (id: string) => void;
  refresh: () => Promise<unknown>;
}

const Ctx = createContext<WorkspaceState | null>(null);

export const workspacesKey = ["workspaces"] as const;

export function useMyWorkspaces(userId: string | undefined) {
  return useQuery({
    queryKey: [...workspacesKey, userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("workspace_members")
        .select("role, workspace:workspaces(id, name, created_at, icon, color)")
        .eq("user_id", userId!);
      if (error) throw error;
      return (data ?? [])
        .filter((r) => r.workspace)
        .map((r) => ({ ...(r.workspace as unknown as Workspace), role: r.role as Role }))
        .sort((a, b) => a.created_at.localeCompare(b.created_at));
    },
  });
}

/** Adres çubuğunda ?w=<ekip> varsa (bildirimden gelinmişse) o ekibe geç. */
function wsFromUrl(): string | null {
  return new URLSearchParams(window.location.search).get("w");
}

export function WorkspaceProvider({
  list,
  refresh,
  children,
}: {
  list: MyWorkspace[];
  refresh: () => Promise<unknown>;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<string | null>(() => wsFromUrl() ?? localStorage.getItem(WS_KEY));
  const current = list.find((w) => w.id === selected) ?? list[0];

  useEffect(() => {
    if (current) localStorage.setItem(WS_KEY, current.id);
  }, [current]);

  const select = useCallback(
    (id: string) => {
      if (id === current?.id) return;
      setSelected(id);
      localStorage.setItem(WS_KEY, id);
    },
    [current?.id],
  );

  // Uygulama açıkken bildirime dokunulursa adres ?w=<ekip> ile gelir
  const location = useLocation();
  useEffect(() => {
    const w = new URLSearchParams(location.search).get("w");
    if (w && w !== current?.id && list.some((x) => x.id === w)) select(w);
  }, [location.search, list, current?.id, select]);

  const value = useMemo(() => ({ list, current, select, refresh }), [list, current, select, refresh]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useWorkspace(): WorkspaceState {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("WorkspaceProvider eksik");
  return ctx;
}

/** Seçili ekibin kimliği (sorgu anahtarlarında kullanılır) */
export const useWsId = () => useWorkspace().current.id;

/** Giriş yapan kişi + seçili ekipteki rolü */
export function useMember(): Member {
  const { profile } = useAuth();
  const { current } = useWorkspace();
  if (!profile) throw new Error("Profil yok");
  return { ...profile, role: current.role };
}
