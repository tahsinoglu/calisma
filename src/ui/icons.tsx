// Excalidraw'ın kendi ikon seti (Tabler tabanlı, aynı çizgi kalınlığı) + aynı dilde birkaç ek ikon.
import { createIcon } from "@excalidraw/excalidraw/components/icons";

export {
  DotsHorizontalIcon,
  PlusIcon,
  TrashIcon,
  DuplicateIcon,
  searchIcon,
  settingsIcon,
  CloseIcon,
  chevronDownIcon,
  chevronLeftIcon,
  sidebarRightIcon,
  checkIcon,
  pencilIcon,
  usersIcon,
  ExportIcon,
  copyIcon,
  LinkIcon,
  messageCircleIcon,
  historyIcon,
  HamburgerMenuIcon,
  ArrowRightIcon,
  alertTriangleIcon,
} from "@excalidraw/excalidraw/components/icons";

const tabler = {
  width: 24,
  height: 24,
  fill: "none",
  strokeWidth: 1.5,
  stroke: "currentColor",
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

const g = (paths: string[]) => (
  <g>
    <path stroke="none" d="M0 0h24v24H0z" fill="none" />
    {paths.map((d) => (
      <path key={d} d={d} />
    ))}
  </g>
);

// tabler: folder
export const folderIcon = createIcon(
  g(["M5 4h4l3 3h7a2 2 0 0 1 2 2v8a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2"]),
  tabler,
);
// tabler: folder-plus
export const folderPlusIcon = createIcon(
  g([
    "M12 19h-7a2 2 0 0 1 -2 -2v-11a2 2 0 0 1 2 -2h4l3 3h7a2 2 0 0 1 2 2v3.5",
    "M16 19h6",
    "M19 16v6",
  ]),
  tabler,
);
// tabler: chalkboard (tahta)
export const boardIcon = createIcon(
  g([
    "M8 19h-3a2 2 0 0 1 -2 -2v-10a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v11a1 1 0 0 1 -1 1",
    "M11 16m0 1a1 1 0 0 1 1 -1h4a1 1 0 0 1 1 1v1a1 1 0 0 1 -1 1h-4a1 1 0 0 1 -1 -1z",
  ]),
  tabler,
);
// tabler: archive
export const archiveIcon = createIcon(
  g([
    "M3 4m0 2a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v0a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2z",
    "M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-10",
    "M10 12l4 0",
  ]),
  tabler,
);
// tabler: archive-off -> geri al
export const unarchiveIcon = createIcon(
  g(["M9 14l-4 -4l4 -4", "M5 10h11a4 4 0 1 1 0 8h-1"]),
  tabler,
);
// tabler: folder-symlink (taşı)
export const moveIcon = createIcon(
  g([
    "M3 21v-4a3 3 0 0 1 3 -3h5",
    "M9 17l3 -3l-3 -3",
    "M14 3v4a1 1 0 0 0 1 1h4",
    "M5 11v-6a2 2 0 0 1 2 -2h7l5 5v11a2 2 0 0 1 -2 2h-9.5",
  ]),
  tabler,
);
// tabler: layout-sidebar
export const sidebarLeftIcon = createIcon(
  g(["M4 4m0 2a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2z", "M9 4l0 16"]),
  tabler,
);
// tabler: logout
export const logoutIcon = createIcon(
  g([
    "M14 8v-2a2 2 0 0 0 -2 -2h-7a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h7a2 2 0 0 0 2 -2v-2",
    "M9 12h12l-3 -3",
    "M18 15l3 -3",
  ]),
  tabler,
);
// tabler: mail
export const mailIcon = createIcon(
  g(["M3 7a2 2 0 0 1 2 -2h14a2 2 0 0 1 2 2v10a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-10z", "M3 7l9 6l9 -6"]),
  tabler,
);
// tabler: checkbox (görevler)
export const tasksIcon = createIcon(
  g(["M9 11l3 3l8 -8", "M20 12v6a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h9"]),
  tabler,
);
// tabler: notes
export const notesIcon = createIcon(
  g([
    "M5 3m0 2a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v14a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2z",
    "M9 7l6 0",
    "M9 11l6 0",
    "M9 15l4 0",
  ]),
  tabler,
);

// tabler: focus-2 (tuvalde göster)
export const locateIcon = createIcon(
  g(["M12 12m-.5 0a.5 .5 0 1 0 1 0a.5 .5 0 1 0 -1 0", "M12 12m-7 0a7 7 0 1 0 14 0a7 7 0 1 0 -14 0", "M12 3l0 2", "M3 12l2 0", "M12 19l0 2", "M19 12l2 0"]),
  tabler,
);

// tabler: chevron-left (iOS geri)
export const backIcon = createIcon(g(["M15 6l-6 6l6 6"]), { ...tabler, strokeWidth: 2 });

// tabler: sun (Bugün)
export const sunIcon = createIcon(
  g(["M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0", "M3 12h1m8 -9v1m8 8h1m-9 8v1m-6.4 -15.4l.7 .7m12.1 -.7l-.7 .7m0 11.4l.7 .7m-12.1 -.7l-.7 .7"]),
  tabler,
);
// tabler: player-play (Odaklan)
export const playIcon = createIcon(g(["M7 4v16l13 -8z"]), tabler);
// tabler: clock-exclamation benzeri (Geciken)
export const clockIcon = createIcon(
  g(["M12 12m-9 0a9 9 0 1 0 18 0a9 9 0 1 0 -18 0", "M12 7v5l3 3"]),
  tabler,
);
// tabler: user (Bana atanan)
export const userIcon = createIcon(
  g(["M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0", "M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"]),
  tabler,
);
// tabler: filter (Filtre)
export const filterIcon = createIcon(g(["M4 4h16v2.172a2 2 0 0 1 -.586 1.414l-4.414 4.414v7l-6 2v-8.5l-4.48 -4.928a2 2 0 0 1 -.52 -1.345v-2.227z"]), tabler);
// tabler: sparkles (örnek proje)
export const sparklesIcon = createIcon(
  g([
    "M16 18a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm0 -12a2 2 0 0 1 2 2a2 2 0 0 1 2 -2a2 2 0 0 1 -2 -2a2 2 0 0 1 -2 2zm-7 12a6 6 0 0 1 6 -6a6 6 0 0 1 -6 -6a6 6 0 0 1 -6 6a6 6 0 0 1 6 6z",
  ]),
  tabler,
);
// tabler: photo (görsel)
export const photoIcon = createIcon(
  g([
    "M15 8h.01",
    "M3 6a3 3 0 0 1 3 -3h12a3 3 0 0 1 3 3v12a3 3 0 0 1 -3 3h-12a3 3 0 0 1 -3 -3v-12z",
    "M3 16l5 -5c.928 -.893 2.072 -.893 3 0l5 5",
    "M14 14l1 -1c.928 -.893 2.072 -.893 3 0l3 3",
  ]),
  tabler,
);
// tabler: palette (simge ve renk)
export const paletteIcon = createIcon(
  g([
    "M12 21a9 9 0 0 1 0 -18c4.97 0 9 3.582 9 8c0 1.06 -.474 2.078 -1.318 2.828c-.844 .75 -1.989 1.172 -3.182 1.172h-2.5a2 2 0 0 0 -1 3.75a1.3 1.3 0 0 1 -1 2.25",
    "M8.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
    "M12.5 7.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
    "M16.5 10.5m-1 0a1 1 0 1 0 2 0a1 1 0 1 0 -2 0",
  ]),
  tabler,
);
