import { supabase } from "./supabase";
import { toast } from "../ui/toast";

/**
 * Kişiyi ekibe (ve seçilen projelere) davet eder. Hesabı yoksa giriş kodu e-postası gönderilir;
 * ilk girişte ekibe ve projelere katılır. Sonucu bildirim olarak gösterir.
 */
export async function inviteByEmail(ws: string, rawEmail: string, projectIds: string[] = []) {
  const email = rawEmail.trim().toLowerCase();
  const { data, error } = await supabase.rpc("invite_to_workspace", {
    p_ws: ws,
    p_email: email,
    p_projects: projectIds,
  });
  if (error) throw error;
  const appUrl = window.location.origin;
  if (data === "already_member") {
    toast(projectIds.length ? `${email} projeye eklendi` : "Bu kişi zaten ekipte");
  } else if (data === "added") {
    toast(`${email} zaten musved kullanıyor, eklendi`);
  } else {
    const { error: mailErr } = await supabase.auth.signInWithOtp({
      email,
      options: { emailRedirectTo: appUrl + "/" },
    });
    if (mailErr) {
      toast(
        `Davet kaydedildi ama e-posta gönderilemedi (${mailErr.message}). Adresi kendiniz iletin: ${appUrl}`,
        "warning",
        10000,
      );
    } else {
      toast(`${email} davet edildi, e-posta gönderildi`);
    }
  }
  return data as "added" | "invited" | "already_member";
}
