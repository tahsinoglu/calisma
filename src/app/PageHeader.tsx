import type { ReactNode } from "react";
import { SidebarToggle } from "./SidebarToggle";

export function PageHeader({ title, actions }: { title: string; actions?: ReactNode }) {
  return (
    <header className="et-page__header">
      <SidebarToggle />
      <h1 className="et-page__title">{title}</h1>
      <div className="et-page__actions">{actions}</div>
    </header>
  );
}
