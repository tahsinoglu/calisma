import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string;

if (!url || !key) {
  throw new Error(
    "VITE_SUPABASE_URL ve VITE_SUPABASE_PUBLISHABLE_KEY tanımlı değil (.env dosyasına bakın).",
  );
}

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    // implicit: e-postadaki bağlantı, isteğin yapıldığı tarayıcıdan farklı bir tarayıcıda da çalışır
    flowType: "implicit",
  },
});

export type Role = "admin" | "member";

export interface Profile {
  user_id: string;
  email: string;
  display_name: string;
  created_at: string;
}

export interface Workspace {
  id: string;
  name: string;
  created_at: string;
  /** Emoji simge (boşsa adın baş harfi) */
  icon?: string | null;
  /** #rrggbb (boşsa marka moru) */
  color?: string | null;
}

/** Ekip üyesi: profil + o ekipteki rolü */
export interface Member {
  user_id: string;
  email: string;
  display_name: string;
  role: Role;
  created_at: string;
}

export interface Project {
  id: string;
  name: string;
  position: number;
  archived_at: string | null;
  /** Emoji simge (boşsa klasör) */
  icon?: string | null;
  /** #rrggbb (boşsa varsayılan renk) */
  color?: string | null;
  /** "Claude'a gönder" paketlerinin gideceği Claude bağlantısının adı */
  claude_target?: string | null;
}

export type ClaudeStatus = "sent" | "working" | "done" | "cancelled";
export interface ClaudeRequest {
  /** Pakete özel erişim anahtarı (claude-inbox fonksiyonu) */
  access_key: string;
  id: string;
  workspace_id: string;
  project_id: string;
  board_id: string | null;
  board_name: string;
  target: string;
  message: string;
  options: Record<string, unknown>;
  package_path: string | null;
  status: ClaudeStatus;
  result: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  done_at: string | null;
}

export interface Board {
  id: string;
  project_id: string;
  workspace_id: string;
  name: string;
  position: number;
  archived_at: string | null;
  updated_at: string;
}

/** Supabase hatasını kullanıcıya gösterilebilir metne çevirir. */
export function errorText(err: unknown): string {
  if (!err) return "Bilinmeyen hata";
  if (typeof err === "string") return err;
  const e = err as { message?: string };
  return e.message || "Bilinmeyen hata";
}
