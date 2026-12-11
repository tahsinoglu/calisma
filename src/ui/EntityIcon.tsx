import type { Project, Workspace } from "../lib/supabase";
import { folderIcon } from "./icons";

/** Açık renk mi (beyaz zemin): yazı koyu, ince kenarlık */
export const isLightColor = (hex?: string | null) => {
  if (!hex || !/^#[0-9a-f]{6}$/i.test(hex)) return false;
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.299 * r + 0.587 * g + 0.114 * b > 200;
};

/** Proje simgesi: emoji seçildiyse emoji, yoksa (renkli) klasör */
export function ProjectIcon({ project, className = "" }: { project?: Pick<Project, "icon" | "color"> | null; className?: string }) {
  if (project?.icon) return <span className={"et-emoji " + className} aria-hidden>{project.icon}</span>;
  return (
    <span className={"et-proj-folder " + className} style={project?.color && !isLightColor(project.color) ? { color: project.color } : undefined} aria-hidden>
      {folderIcon}
    </span>
  );
}

/** Ekip simgesi: renkli kare + emoji ya da adın baş harfi */
export function WorkspaceAvatar({ ws, className = "et-ws-switcher__avatar" }: { ws: Pick<Workspace, "name" | "icon" | "color">; className?: string }) {
  return (
    <span className={className + (ws.icon ? " has-emoji" : "") + (isLightColor(ws.color) ? " is-light" : "")} style={ws.color ? { background: ws.color } : undefined} aria-hidden>
      {ws.icon || ws.name.slice(0, 1).toLocaleUpperCase("tr")}
    </span>
  );
}
