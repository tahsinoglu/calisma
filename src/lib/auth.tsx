import type { Session } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, type Profile } from "./supabase";

interface AuthState {
  loading: boolean;
  session: Session | null;
  /** Kişinin profili (kayıt olunca otomatik oluşur) */
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  /** Kayıt ya da "Şifremi unuttum" kodla doğrulandıktan sonra şifre belirleme ekranı gösterilir */
  mustSetPassword: boolean;
  setMustSetPassword: (v: boolean) => void;
}

const SET_PW_KEY = "et.setPassword";

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [mustSetPassword, setMustSetPasswordState] = useState(() => localStorage.getItem(SET_PW_KEY) === "1");
  const setMustSetPassword = (v: boolean) => {
    if (v) localStorage.setItem(SET_PW_KEY, "1");
    else localStorage.removeItem(SET_PW_KEY);
    setMustSetPasswordState(v);
  };
  const qc = useQueryClient();

  const loadProfile = async (s: Session | null) => {
    if (!s) {
      setProfile(null);
      return;
    }
    const { data } = await supabase.from("profiles").select("*").eq("user_id", s.user.id).maybeSingle();
    setProfile((data as Profile) ?? null);
  };

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      // Başka hesapla girilirse önceki hesabın verisi görünmesin
      if (event === "SIGNED_OUT") {
        qc.clear();
        setMustSetPassword(false);
      }
      if (event === "PASSWORD_RECOVERY") setMustSetPassword(true);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // Supabase önerisi: dinleyici içinde await etme, bir sonraki tura bırak
        setTimeout(() => loadProfile(s).finally(() => setLoading(false)), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AuthContext.Provider value={{
        loading,
        session,
        profile,
        refreshProfile: () => loadProfile(session),
        mustSetPassword,
        setMustSetPassword,
      }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider eksik");
  return ctx;
}
