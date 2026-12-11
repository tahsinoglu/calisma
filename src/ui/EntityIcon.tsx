import type { Project, Workspace } from "../lib/supabase";
import { folderIcon } from "./icons";

/** Proje simgesi: emoji seçildiyse emoji, yoksa (renkli) klasör */
export function ProjectIcon({ project, className = "" }: { project?: Pick<Project, "icon" | "color"> | null; className?: string }) {
  if (project?.icon) return <span className={"et-emoji " + className} aria-hidden>{project.icon}</span>;
  return (
    <span className={"et-proj-folder " + className} style={project?.color ? { color: project.color } : undefined} aria-hidden>
      {folderIcon}
    </span>
  );
}

/** Ekip simgesi: renkli kare + emoji ya da adın baş harfi */
export function WorkspaceAvatar({ ws, className = "et-ws-switcher__avatar" }: { ws: Pick<Workspace, "name" | "icon" | "color">; className?: string }) {
  return (
    <span className={className + (ws.icon ? " has-emoji" : "")} style={ws.color ? { background: ws.color } : undefined} aria-hidden>
      {ws.icon || ws.name.slice(0, 1).toLocaleUpperCase("tr")}
    </span>
  );
}
