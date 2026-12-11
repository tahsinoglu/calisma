import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { refreshPushSubscription } from "../lib/push";
import { Sidebar } from "../features/boards/Sidebar";
import { SearchDialog } from "../features/search/SearchDialog";
import { isModKey } from "../lib/platform";
import { useIsPhone } from "../lib/useIsPhone";
import { TabBar } from "./TabBar";
import { FocusProvider } from "../features/focus/Focus";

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
  const [searchOpen, setSearchOpen] = useState(false);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((o) => {
      if (!isNarrow()) localStorage.setItem(SIDEBAR_KEY, o ? "0" : "1");
      return !o;
    });
  }, []);
  const openSearch = useCallback(() => setSearchOpen(true), []);

  // Bildirime tıklanınca service worker açık pencereye adres gönderir
  const navigate = useNavigate();
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type === "navigate" && typeof e.data.url === "string") navigate(e.data.url);
    };
    navigator.serviceWorker.addEventListener("message", onMsg);
    refreshPushSubscription().catch(() => {});
    return () => navigator.serviceWorker.removeEventListener("message", onMsg);
  }, [navigate]);

  // Dar ekranda sayfa değişince kenar çubuğunu kapat
  useEffect(() => {
    if (isNarrow()) setSidebarOpen(false);
  }, [location.pathname]);

  // Kısayollar (yakalama aşamasında: Excalidraw'dan önce)
  //  Cmd/Ctrl + K : arama (Excalidraw'daki "bağlantı ekle" yerine; o işlem sağ tık menüsünde duruyor)
  //  Cmd/Ctrl + . : kenar çubuğu aç/kapat (Excalidraw'da boş)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isModKey(e) || e.altKey) return;
      if (!e.shiftKey && e.key.toLowerCase() === "k") {
        e.preventDefault();
        e.stopPropagation();
        setSearchOpen((o) => !o);
      } else if (!e.shiftKey && e.key === ".") {
        e.preventDefault();
        e.stopPropagation();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [toggleSidebar]);

  // Telefon: açılış Bugün; Tahtalar sekmesi proje listesi (kenar çubuğu tam ekran), altta sekme çubuğu; tahtada geri düğmesi
  const phone = useIsPhone();
  const mobileHome = phone && location.pathname === "/tahtalar";
  const tabBar = phone && !location.pathname.startsWith("/t/");

  return (
    <ShellContext.Provider value={{ sidebarOpen, toggleSidebar, openSearch }}>
      <FocusProvider>
      <div
        className={
          "et-shell" + (sidebarOpen && !mobileHome ? " is-sidebar-open" : "") + (tabBar ? " has-tabbar" : "")
        }
      >
        <div className="et-shell__sidebar">
          <Sidebar onCollapse={toggleSidebar} onSearch={openSearch} />
        </div>
        {sidebarOpen && <div className="et-shell__scrim" onClick={toggleSidebar} />}
        <main className="et-shell__main">
          {mobileHome ? (
            <div className="et-mobile-home">
              <Sidebar onCollapse={() => {}} onSearch={openSearch} mobile />
            </div>
          ) : (
            <Outlet />
          )}
        </main>
        {tabBar && <TabBar />}
      </div>
      {searchOpen && <SearchDialog onClose={() => setSearchOpen(false)} />}
      </FocusProvider>
    </ShellContext.Provider>
  );
}
