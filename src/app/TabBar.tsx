import { NavLink } from "react-router-dom";
import { boardIcon, settingsIcon, tasksIcon } from "../ui/icons";
import { useTasks } from "../lib/notesTasks";
import { useAuth } from "../lib/auth";

/** Telefonda alt sekme çubuğu (iOS tarzı). Tahta açıkken gizlenir. */
export function TabBar() {
  const { session } = useAuth();
  const tasks = useTasks();
  const mine = (tasks.data ?? []).filter((t) => t.assignee_id === session?.user.id && t.status !== "done").length;
  const item = (to: string, icon: React.ReactNode, label: string, badge?: number) => (
    <NavLink to={to} end className={({ isActive }) => "et-tabbar__item" + (isActive ? " is-active" : "")}>
      <span className="et-tabbar__icon">
        {icon}
        {badge ? <span className="et-tabbar__badge">{badge > 99 ? "99+" : badge}</span> : null}
      </span>
      <span>{label}</span>
    </NavLink>
  );
  return (
    <nav className="et-tabbar" aria-label="Ana gezinme">
      {item("/", boardIcon, "Tahtalar")}
      {item("/gorevler", tasksIcon, "Görevler", mine)}
      {item("/ayarlar", settingsIcon, "Ayarlar")}
    </nav>
  );
}
