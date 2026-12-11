import { NavLink } from "react-router-dom";
import { boardIcon, sunIcon, tasksIcon } from "../ui/icons";
import { useWorkspace } from "../lib/workspace";
import { WorkspaceAvatar } from "../ui/EntityIcon";
import { useMyDay, useTasks } from "../lib/notesTasks";

/** Telefonda alt sekme çubuğu (iOS tarzı): Bugün · Görevler · Tahtalar · Hesap (ekip + ayarlar). Tahta açıkken gizlenir. */
export function TabBar() {
  const tasks = useTasks();
  const myDay = useMyDay();
  const { current } = useWorkspace();
  const openToday = (myDay.data ?? []).filter((i) =>
    tasks.data?.some((t) => t.id === i.task_id && t.status !== "done"),
  ).length;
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
      {item("/bugun", sunIcon, "Bugün", openToday)}
      {item("/gorevler", tasksIcon, "Görevler")}
      {item("/tahtalar", boardIcon, "Tahtalar")}
      {item("/ayarlar", <WorkspaceAvatar ws={current} className="et-tabbar__ws" />, "Hesap")}
    </nav>
  );
}
