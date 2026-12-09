import type { Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase, type Member } from "./supabase";

interface AuthState {
  loading: boolean;
  session: Session | null;
  /** Ekip üyeliği; giriş yapmış ama davetli olmayan kullanıcıda null. */
  member: Member | null;
  refreshMember: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [member, setMember] = useState<Member | null>(null);
  const [loading, setLoading] = useState(true);

  const loadMember = async (s: Session | null) => {
    if (!s) {
      setMember(null);
      return;
    }
    const { data } = await supabase
      .from("members")
      .select("*")
      .eq("user_id", s.user.id)
      .maybeSingle();
    setMember((data as Member) ?? null);
  };

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      setSession(data.session);
      await loadMember(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED") {
        // Supabase önerisi: dinleyici içinde await etme, bir sonraki tura bırak
        setTimeout(() => loadMember(s).finally(() => setLoading(false)), 0);
      }
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{ loading, session, member, refreshMember: () => loadMember(session) }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("AuthProvider eksik");
  return ctx;
}

export function useMember(): Member {
  const { member } = useAuth();
  if (!member) throw new Error("Üye bilgisi yok");
  return member;
}
