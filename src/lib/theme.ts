import { useEffect, useState } from "react";

/** Tema tercihi: varsayılan açık. Seçim bu cihazda saklanır (index.html'deki erken betik de okur). */
export type ThemePref = "light" | "dark" | "system";
const KEY = "et.theme";
const EVENT = "et-theme-change";
const query = "(prefers-color-scheme: dark)";

export function getThemePref(): ThemePref {
  const v = localStorage.getItem(KEY);
  return v === "dark" || v === "system" ? v : "light";
}

function resolve(pref: ThemePref): "light" | "dark" {
  if (pref === "system") return window.matchMedia(query).matches ? "dark" : "light";
  return pref;
}

export function applyTheme(pref: ThemePref = getThemePref()) {
  const t = resolve(pref);
  document.documentElement.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", t === "dark" ? "#161618" : "#ffffff");
}

export function setThemePref(pref: ThemePref) {
  localStorage.setItem(KEY, pref);
  applyTheme(pref);
  window.dispatchEvent(new Event(EVENT));
}

/** Etkin tema ve tercih. Sistem teması değişince ("Sistem" seçiliyse) güncellenir. */
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(getThemePref);
  const [sysDark, setSysDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const onPref = () => setPref(getThemePref());
    const mql = window.matchMedia(query);
    const onSys = (e: MediaQueryListEvent) => {
      setSysDark(e.matches);
      if (getThemePref() === "system") applyTheme("system");
    };
    window.addEventListener(EVENT, onPref);
    mql.addEventListener("change", onSys);
    return () => {
      window.removeEventListener(EVENT, onPref);
      mql.removeEventListener("change", onSys);
    };
  }, []);
  const theme: "light" | "dark" = pref === "system" ? (sysDark ? "dark" : "light") : pref;
  return { pref, theme, setPref: setThemePref };
}
