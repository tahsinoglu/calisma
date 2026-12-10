import { useEffect, useState } from "react";

const query = "(max-width: 767px)";

/** Dar ekran (telefon) mu? Döndürünce/pencere daralınca güncellenir. */
export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mql = window.matchMedia(query);
    const on = (e: MediaQueryListEvent) => setPhone(e.matches);
    mql.addEventListener("change", on);
    return () => mql.removeEventListener("change", on);
  }, []);
  return phone;
}
