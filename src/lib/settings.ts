import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "./supabase";

export interface UserSettings {
  auto_note: boolean;
  notify_assign: boolean;
  notify_remind: boolean;
  notify_morning: boolean;
}
const DEFAULTS: UserSettings = { auto_note: true, notify_assign: true, notify_remind: true, notify_morning: true };

export function useUserSettings() {
  return useQuery({
    queryKey: ["user_settings"],
    queryFn: async (): Promise<UserSettings> => {
      const { data, error } = await supabase.from("user_settings").select("auto_note, notify_assign, notify_remind, notify_morning").maybeSingle();
      if (error) throw error;
      return { ...DEFAULTS, ...(data ?? {}) };
    },
    staleTime: 5 * 60_000,
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<UserSettings>) => {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase
        .from("user_settings")
        .upsert({ user_id: u.user!.id, ...patch }, { onConflict: "user_id" });
      if (error) throw error;
    },
    onMutate: (patch) => {
      qc.setQueryData<UserSettings>(["user_settings"], (old) => ({ ...DEFAULTS, ...old, ...patch }));
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["user_settings"] }),
  });
}
