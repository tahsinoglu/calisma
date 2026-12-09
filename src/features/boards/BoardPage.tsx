import {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
  Sidebar,
  restoreElements,
  useHandleLibrary,
} from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SidebarToggle } from "../../app/SidebarToggle";
import { LAST_BOARD_KEY } from "../../app/HomePage";
import { useSystemTheme } from "../../lib/useSystemTheme";
import { errorText } from "../../lib/supabase";
import { useBoards, useProjects } from "../../lib/queries";
import { loadBoard, useBoardSync, type LoadedBoard, type SaveStatus } from "./useBoardSync";
import { loadBoardFiles, referencedFileIds, uploadMissingFiles } from "./files";
import { AutoNoteController } from "./autoNote";
import { useUserSettings } from "../../lib/settings";
import { toast } from "../../ui/toast";
import { notesIcon, tasksIcon } from "../../ui/icons";
import { NotesPanel } from "../notes/NotesPanel";
import { BoardTasksPanel } from "../tasks/BoardTasksPanel";
import { useNotes, useTasks } from "../../lib/notesTasks";
import { ExportButton } from "../export/ExportButton";
import { BoardContext, describe, pickSelected, type BoardCtx } from "./boardContext";

const PANEL = "ekip";
type PanelTab = "notlar" | "gorevler";

/** Tahta sayfası: /t/:boardId */
export function BoardPage() {
  const { boardId } = useParams();
  const navigate = useNavigate();
  const query = useQuery({
    queryKey: ["board", boardId],
    queryFn: () => loadBoard(boardId!),
    enabled: !!boardId,
    // Excalidraw kendi durumunu tutar; arka planda yeniden çekip tuvali sıfırlamasın
    staleTime: Infinity,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (query.data) localStorage.setItem(LAST_BOARD_KEY, query.data.id);
  }, [query.data]);

  if (query.isLoading) return <div className="et-board-loading">Tahta yükleniyor…</div>;
  if (query.error)
    return <BoardMessage text={"Tahta yüklenemedi: " + errorText(query.error)} />;
  if (!query.data)
    return (
      <BoardMessage
        text="Bu tahta bulunamadı. Silinmiş olabilir ya da bağlantı hatalı."
        action={() => navigate("/")}
      />
    );
  return <BoardEditor key={query.data.id} board={query.data} />;
}

function BoardMessage({ text, action }: { text: string; action?: () => void }) {
  return (
    <div className="et-page">
      <header className="et-page__header">
        <SidebarToggle />
      </header>
      <div className="et-page__body et-empty">
        <p>{text}</p>
        {action && (
          <button className="et-btn" onClick={action}>
            Ana sayfaya dön
          </button>
        )}
      </div>
    </div>
  );
}

const viewportKey = (id: string) => `et.viewport.${id}`;

/** Excalidraw şekil kütüphanesi bu cihazda saklanır (tüm tahtalarda ortak) */
const LIBRARY_KEY = "et.library";
const libraryAdapter = {
  async load() {
    try {
      return JSON.parse(localStorage.getItem(LIBRARY_KEY) || "null");
    } catch {
      return null;
    }
  },
  async save(data: { libraryItems: unknown }) {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(data));
  },
};

function BoardEditor({ board }: { board: LoadedBoard }) {
  const theme = useSystemTheme();
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const projects = useProjects();
  const boards = useBoards();
  const meta = boards.data?.find((b) => b.id === board.id);
  const project = projects.data?.find((p) => p.id === meta?.project_id);
  const boardName = meta?.name ?? board.name;

  useEffect(() => {
    document.title = `${boardName} · Ekip Tahtası`;
    return () => {
      document.title = "Ekip Tahtası";
    };
  }, [boardName]);

  useHandleLibrary({ excalidrawAPI: api, adapter: libraryAdapter as never });

  // ── Görseller: Storage'dan yükle, kaydederken eksikleri yükle ──
  const knownFiles = useRef<Set<string>>(new Set()); // Storage'da kaydı olanlar
  const loadedFiles = useRef<Set<string>>(new Set()); // Excalidraw'a verilmiş olanlar
  const loadMissingFiles = useCallback(
    async (target: ExcalidrawImperativeAPI) => {
      const wanted = referencedFileIds(target.getSceneElementsIncludingDeleted());
      for (const id of Object.keys(target.getFiles())) loadedFiles.current.add(id);
      const need = [...wanted].filter((id) => !loadedFiles.current.has(id));
      try {
        const { files, known } = await loadBoardFiles(board.id, new Set(need));
        known.forEach((id) => knownFiles.current.add(id));
        if (files.length && !target.isDestroyed) {
          target.addFiles(files);
          files.forEach((f) => loadedFiles.current.add(f.id));
        }
      } catch (err) {
        toast("Görseller yüklenemedi: " + errorText(err), "error");
      }
    },
    [board.id],
  );
  useEffect(() => {
    if (api) loadMissingFiles(api);
  }, [api, loadMissingFiles]);

  const beforeSave = useCallback(
    (elements: Parameters<typeof uploadMissingFiles>[1], files: Parameters<typeof uploadMissingFiles>[2]) =>
      uploadMissingFiles(board.id, elements, files, knownFiles.current),
    [board.id],
  );

  // ── Otomatik not kutusu ──
  const settings = useUserSettings();
  const autoNoteEnabled = settings.data?.auto_note ?? true;
  const autoNote = useMemo(() => (api ? new AutoNoteController(api) : null), [api]);
  useEffect(() => {
    if (!autoNote) return;
    window.addEventListener("keydown", autoNote.onKeyDown, true);
    return () => window.removeEventListener("keydown", autoNote.onKeyDown, true);
  }, [autoNote]);

  const onRemoteScene = useCallback(
    (remote: LoadedBoard) => {
      if (!api) return;
      autoNote?.cancel();
      const elements = restoreElements(remote.scene.elements, null);
      api.updateScene({ elements, captureUpdate: CaptureUpdateAction.NEVER });
      sync.markClean(api.getSceneElementsIncludingDeleted(), remote.version);
      loadMissingFiles(api);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, autoNote, loadMissingFiles],
  );

  const sync = useBoardSync({
    boardId: board.id,
    api,
    initialVersion: board.version,
    onRemoteScene,
    beforeSave,
  });

  // ── Seçili öğe (not/görev bağlamak için) ──
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const selKey = useRef("");
  const trackSelection = (appState: AppState, elements: readonly { id: string }[]) => {
    const key = Object.keys(appState.selectedElementIds).join(",");
    if (key === selKey.current) return;
    selKey.current = key;
    setSelectedElementId(
      pickSelected(appState.selectedElementIds, elements as Parameters<typeof pickSelected>[1]),
    );
  };

  const focusElement = useCallback(
    (elementId: string) => {
      if (!api) return false;
      const el = api.getSceneElements().find((e) => e.id === elementId);
      if (!el) return false;
      api.setViewport({ target: el, fit: "scale-down", animation: true });
      api.selection.select(el.id);
      return true;
    },
    [api],
  );
  const describeElement = useCallback(
    (elementId: string) => describe(api?.getSceneElementsIncludingDeleted().find((e) => e.id === elementId)),
    // seçim değişince yeniden hesaplansın (yeni öğeler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [api, selectedElementId],
  );
  const ctx: BoardCtx = useMemo(
    () => ({ boardId: board.id, api, selectedElementId, focusElement, describeElement }),
    [board.id, api, selectedElementId, focusElement, describeElement],
  );

  // ── Sağ panel ve adres parametreleri (?panel=notlar|gorevler, ?el=<öğe>) ──
  const [params, setParams] = useSearchParams();
  const notes = useNotes();
  const tasks = useTasks();
  const noteCount = notes.data?.filter((n) => n.board_id === board.id).length ?? 0;
  const openTaskCount = tasks.data?.filter((t) => t.board_id === board.id && t.status !== "done").length ?? 0;
  useEffect(() => {
    if (!api) return;
    const panel = params.get("panel") as PanelTab | null;
    const el = params.get("el");
    if (!panel && !el) return;
    if (panel) api.toggleSidebar({ name: PANEL, tab: panel, force: true });
    if (el) {
      // görseller yüklensin diye kısa bir gecikme
      window.setTimeout(() => {
        if (!focusElement(el)) toast("Bağlı öğe tuvalde bulunamadı", "warning");
      }, 150);
    }
    const next = new URLSearchParams(params);
    next.delete("panel");
    next.delete("el");
    setParams(next, { replace: true });
  }, [api, params, setParams, focusElement]);

  // Kişisel görünüm (kaydırma/yakınlaştırma) bu cihazda tahta başına saklanır
  const initialData = useMemo(() => {
    let view: Partial<AppState> = {};
    try {
      view = JSON.parse(localStorage.getItem(viewportKey(board.id)) || "{}");
    } catch {
      /* yok say */
    }
    return {
      elements: board.scene.elements ?? [],
      appState: { ...board.scene.appState, ...view },
      scrollToContent: !view.scrollX && (board.scene.elements?.length ?? 0) > 0,
    };
  }, [board]);

  const viewTimer = useRef<number | null>(null);
  const rememberViewport = (appState: AppState) => {
    if (viewTimer.current) window.clearTimeout(viewTimer.current);
    viewTimer.current = window.setTimeout(() => {
      localStorage.setItem(
        viewportKey(board.id),
        JSON.stringify({ scrollX: appState.scrollX, scrollY: appState.scrollY, zoom: appState.zoom }),
      );
    }, 500);
  };

  return (
    <BoardContext.Provider value={ctx}>
    <div className="board-canvas">
      <Excalidraw
        langCode="tr-TR"
        theme={theme}
        aiEnabled={false}
        initialData={initialData}
        onInitialize={setApi}
        onChange={(elements, appState, files) => {
          sync.onChange(elements, appState, files);
          autoNote?.onChange(appState);
          trackSelection(appState, elements);
          rememberViewport(appState);
        }}
        onImagesInserted={(images) => {
          if (autoNoteEnabled) autoNote?.onImagesInserted(images);
        }}
        UIOptions={{
          // Sağ panel, tuval bu genişliği geçince sabitlenir (sol kenar çubuğuyla iPad yatayda da)
          dockedSidebarBreakpoint: 860,
          canvasActions: {
            // Bizim kaydetme/yükleme sistemimiz var; dosyaya kaydet/aç menüde kalsın, ama sahne sıfırlama yok
            clearCanvas: false,
          },
        }}
        renderTopRightUI={() => (
          <div className="et-top-right">
          <ExportButton boardName={boardName} projectName={project?.name ?? null} />
          <Sidebar.Trigger
            name={PANEL}
            tab="notlar"
            icon={notesIcon}
            title="Notlar ve görevler"
            className="et-panel-trigger"
          >
            {noteCount + openTaskCount > 0 ? (
              <span className="et-panel-trigger__count">{noteCount + openTaskCount}</span>
            ) : null}
          </Sidebar.Trigger>
          </div>
        )}
        renderTopLeftUI={() => (
          <div className="et-board-title">
            <SidebarToggle />
            <div className="et-board-title__text">
              {project && <span className="et-board-title__project">{project.name}</span>}
              <span className="et-board-title__name">{boardName}</span>
            </div>
            <SaveIndicator status={sync.status} />
          </div>
        )}
      >
        <MainMenu>
          <MainMenu.DefaultItems.SaveAsImage />
          <MainMenu.DefaultItems.Export />
          <MainMenu.DefaultItems.SearchMenu />
          <MainMenu.DefaultItems.CommandPalette />
          <MainMenu.DefaultItems.Help />
          <MainMenu.Separator />
          <MainMenu.DefaultItems.Preferences />
          <MainMenu.DefaultItems.ChangeCanvasBackground />
        </MainMenu>
        <Sidebar name={PANEL} docked className="et-sidebar-panel">
          <Sidebar.Tabs>
            <Sidebar.Header>
              <Sidebar.TabTriggers>
                <Sidebar.TabTrigger tab="notlar">
                  <span className="et-tab">
                    {notesIcon} Notlar{noteCount ? <span className="et-tab__count">{noteCount}</span> : null}
                  </span>
                </Sidebar.TabTrigger>
                <Sidebar.TabTrigger tab="gorevler">
                  <span className="et-tab">
                    {tasksIcon} Görevler
                    {openTaskCount ? <span className="et-tab__count">{openTaskCount}</span> : null}
                  </span>
                </Sidebar.TabTrigger>
              </Sidebar.TabTriggers>
            </Sidebar.Header>
            <Sidebar.Tab tab="notlar">
              <NotesPanel />
            </Sidebar.Tab>
            <Sidebar.Tab tab="gorevler">
              <BoardTasksPanel />
            </Sidebar.Tab>
          </Sidebar.Tabs>
        </Sidebar>
      </Excalidraw>
    </div>
    </BoardContext.Provider>
  );
}

function SaveIndicator({ status }: { status: SaveStatus }) {
  const text: Record<SaveStatus, string> = {
    idle: "",
    dirty: "Kaydedilmedi",
    saving: "Kaydediliyor…",
    saved: "Kaydedildi",
    error: "Kaydedilemedi",
  };
  if (!text[status]) return null;
  return <span className={"et-save is-" + status}>{text[status]}</span>;
}
