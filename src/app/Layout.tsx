import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "../features/boards/Sidebar";
import { isModKey } from "../lib/platform";

const SIDEBAR_KEY = "et.sidebarOpen";
const isNarrow = () => window.matchMedia("(max-width: 767px)").matches;

interface ShellState {
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  openSearch: () => void;
}
const ShellContext = createContext<ShellState>({
  sidebarOpen: true,
  toggleSidebar: () => {},
  openSearch: () => {},
});
export const useShell = () => useContext(ShellContext);

export function Layout() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(() =>
    isNarrow() ? false : localStorage.getItem(SIDEBAR_KEY) !== "0",
  );
  const [, setSearchOpen] = useState(false);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((o) => {
      if (!isNarrow()) localStorage.setItem(SIDEBAR_KEY, o ? "0" : "1");
      return !o;
    });
  }, []);
  const openSearch = useCallback(() => setSearchOpen(true), []);

  // Dar ekranda sayfa değişince kenar çubuğunu kapat
  useEffect(() => {
    if (isNarrow()) setSidebarOpen(false);
  }, [location.pathname]);

  // Cmd/Ctrl + . : kenar çubuğu aç/kapat (Excalidraw'da boş bir kısayol)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isModKey(e) && !e.shiftKey && !e.altKey && e.key === ".") {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggleSidebar]);

  return (
    <ShellContext.Provider value={{ sidebarOpen, toggleSidebar, openSearch }}>
      <div className={"et-shell" + (sidebarOpen ? " is-sidebar-open" : "")}>
        <div className="et-shell__sidebar">
          <Sidebar onCollapse={toggleSidebar} onSearch={openSearch} />
        </div>
        {sidebarOpen && <div className="et-shell__scrim" onClick={toggleSidebar} />}
        <main className="et-shell__main">
          <Outlet />
        </main>
      </div>
    </ShellContext.Provider>
  );
}
