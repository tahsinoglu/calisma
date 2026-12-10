import type { ReactNode } from "react";
import { SidebarToggle } from "./SidebarToggle";
import { useIsPhone } from "../lib/useIsPhone";

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  // Telefonda gezinme alttaki sekme çubuğunda
  const phone = useIsPhone();
  return (
    <header className="et-page__header">
      {!phone && <SidebarToggle />}
      <h1 className="et-page__title">{title}</h1>
      <div className="et-page__actions">{actions}</div>
    </header>
  );
}
