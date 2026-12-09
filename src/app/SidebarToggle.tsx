import { useShell } from "./Layout";
import { sidebarLeftIcon } from "../ui/icons";

/** Kenar çubuğu kapalıyken onu açan düğme (tahta sayfasında Excalidraw'ın sol üstünde, diğer sayfalarda başlıkta). */
export function SidebarToggle({ always = false }: { always?: boolean }) {
  const { sidebarOpen, toggleSidebar } = useShell();
  if (sidebarOpen && !always) return null;
  return (
    <button
      className="et-icon-btn et-island-btn"
      title="Kenar çubuğu"
      aria-label="Kenar çubuğunu göster"
      onClick={toggleSidebar}
    >
      {sidebarLeftIcon}
    </button>
  );
}
