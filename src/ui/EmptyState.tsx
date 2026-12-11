import type { ReactNode } from "react";

/** Boş ekran: büyük renkli ikon, kısa başlık, bir cümle ve tek düğme */
export function EmptyState({
  icon,
  tone = "primary",
  title,
  text,
  action,
}: {
  icon: ReactNode;
  tone?: "primary" | "sun" | "green" | "blue" | "red";
  title: string;
  text?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="et-emptystate">
      <span className={"et-emptystate__icon is-" + tone}>{icon}</span>
      <h2 className="et-emptystate__title">{title}</h2>
      {text && <p className="et-emptystate__text">{text}</p>}
      {action}
    </div>
  );
}
