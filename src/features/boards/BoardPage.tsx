import {
  CaptureUpdateAction,
  Excalidraw,
  MainMenu,
  Sidebar,
  restoreElements,
  newElementWith,
  useHandleLibrary,
} from "@excalidraw/excalidraw";
import { ROUNDNESS } from "@excalidraw/common";
import type { ExcalidrawElement, ExcalidrawImageElement, NonDeleted } from "@excalidraw/element/types";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SidebarToggle } from "../../app/SidebarToggle";
import { useIsPhone } from "../../lib/useIsPhone";
import { lastBoardInWsKey } from "../../app/HomePage";
import { useMember, useWorkspace } from "../../lib/workspace";
import { useCollab } from "./useCollab";
import { useTheme } from "../../lib/theme";
import { errorText } from "../../lib/supabase";
import { useBoards, useProjects } from "../../lib/queries";
import { loadBoard, useBoardSync, type LoadedBoard } from "./useBoardSync";
import { loadBoardFiles, referencedFileIds, uploadMissingFiles } from "./files";
import { AutoNoteController } from "./autoNote";
import { useUserSettings } from "../../lib/settings";
import { toast } from "../../ui/toast";
import { PlusIcon, backIcon, notesIcon, tasksIcon } from "../../ui/icons";
import { NotesPanel } from "../notes/NotesPanel";
import { BoardTasksPanel } from "../tasks/BoardTasksPanel";
import { CanvasTasks, type Box, type CanvasView } from "../tasks/CanvasTasks";
import { BoardQuickAdd } from "../tasks/BoardQuickAdd";
import { useNotes, useTasks } from "../../lib/notesTasks";
import { ClaudeStatusPill } from "../export/ClaudeSend";
import { ExportButton } from "../export/ExportButton";
import { BoardTabs } from "./BoardTabs";
import { lastBoardKey } from "./boardActions";
import { BoardContext, describe, pickSelected, type BoardCtx } from "./boardContext";

const PANEL = "ekip";
type PanelTab = "notlar" | "gorevler";

const BOX_MODE_KEY = "et.boxSelectionMode";
const SNAP_KEY = "et.snap"; // hizalama çizgileri: varsayılan açık, Tercihler'den kapatılabilir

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

  // Tahta başka bir ekibinizdeyse (ör. paylaşılan bağlantıdan gelindiyse) o ekibe geç
  const ws = useWorkspace();
  const boardWs = query.data?.workspace_id;
  const wrongWs = !!boardWs && boardWs !== ws.current.id;
  // Yalnızca tahta yüklendiğinde bakılır; kullanıcı ekip değiştirirse geri çevrilmez
  const selectWs = ws.select;
  const currentWsRef = useRef(ws.current.id);
  currentWsRef.current = ws.current.id;
  useEffect(() => {
    if (boardWs && boardWs !== currentWsRef.current) selectWs(boardWs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [boardWs]);

  useEffect(() => {
    if (query.data && !wrongWs) localStorage.setItem(lastBoardInWsKey(query.data.workspace_id), query.data.id);
  }, [query.data, wrongWs]);

  if (query.isLoading || wrongWs) return <div className="et-board-loading">Tahta yükleniyor…</div>;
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
  const { theme } = useTheme();
  const phone = useIsPhone();
  const navigate = useNavigate();
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const projects = useProjects();
  const boards = useBoards();
  const meta = boards.data?.find((b) => b.id === board.id);
  const project = projects.data?.find((p) => p.id === meta?.project_id);
  const boardName = meta?.name ?? board.name;

  useEffect(() => {
    document.title = `${boardName} · musved`;
    return () => {
      document.title = "musved";
    };
  }, [boardName]);
  useEffect(() => {
    if (meta?.project_id) localStorage.setItem(lastBoardKey(meta.project_id), board.id);
  }, [meta?.project_id, board.id]);

  useHandleLibrary({ excalidrawAPI: api, adapter: libraryAdapter as never });

  // ── Görseller: Storage'dan yükle, kaydederken eksikleri yükle ──
  const knownFiles = useRef<Set<string>>(new Set()); // Storage'da kaydı olanlar
  const loadedFiles = useRef<Set<string>>(new Set()); // Excalidraw'a verilmiş olanlar
  const loadMissingFiles = useCallback(
    async (target: ExcalidrawImperativeAPI) => {
      const wanted = referencedFileIds(target.getSceneElementsIncludingDeleted());
      for (const id of Object.keys(target.getFiles())) loadedFiles.current.add(id);
      const need = [...wanted].filter((id) => !loadedFiles.current.has(id));
      if (!need.length) return;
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

  // Canlı çizim ile kaydetme birbirini çağırıyor; döngüsel bağımlılık için ref
  const collabRef = useRef<ReturnType<typeof useCollab> | null>(null);
  const sync = useBoardSync({
    boardId: board.id,
    api,
    initialVersion: board.version,
    onRemoteScene,
    beforeSave,
    onSaved: (version) => collabRef.current?.announceSaved(version),
    isCollaborating: () => (collabRef.current?.peerCountRef.current ?? 0) > 0,
  });

  // ── Canlı çizim (Aşama 3) ──
  const me = useMember();
  const collab = useCollab({
    boardId: board.id,
    api,
    me: { userId: me.user_id, name: me.display_name || me.email },
    beforeApplyRemote: sync.acceptRemoteVersion,
    onPeerSaved: (version) => {
      sync.setKnownVersion(version);
      // Kaydedenin yüklediği yeni görseller artık indirilebilir
      if (api) loadMissingFiles(api);
    },
  });
  collabRef.current = collab;
  // Hata ayıklama / test: localStorage "et.debug" = "1" ise API pencereye açılır
  useEffect(() => {
    if (api && localStorage.getItem("et.debug") === "1") (window as unknown as { __api: unknown }).__api = api;
  }, [api]);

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

  // ── "Altına not ekle": tek görsel seçiliyken ve notu yokken altında küçük düğme ──
  const [panelOpen, setPanelOpen] = useState(false);
  const [propsShown, setPropsShown] = useState(false);
  const snapping = useRef(false);
  const [noteChip, setNoteChip] = useState<{ imageId: string; x: number; y: number } | null>(null);
  const chipKey = useRef("");
  const trackNoteChip = (appState: AppState, elements: readonly ExcalidrawElement[]) => {
    let next: { imageId: string; x: number; y: number } | null = null;
    const ids = Object.keys(appState.selectedElementIds).filter((id) => appState.selectedElementIds[id]);
    const busy =
      appState.editingTextElement ||
      appState.selectedElementsAreBeingDragged ||
      appState.isResizing ||
      appState.isRotating ||
      appState.viewModeEnabled ||
      appState.croppingElementId;
    if (ids.length === 1 && !busy) {
      const img = elements.find((e) => e.id === ids[0] && !e.isDeleted && e.type === "image");
      if (img) {
        const hasNote = elements.some(
          (e) => !e.isDeleted && e.type === "text" && e.groupIds.some((g) => img.groupIds.includes(g)),
        );
        if (!hasNote) {
          const z = appState.zoom.value;
          next = {
            imageId: img.id,
            x: (img.x + appState.scrollX) * z,
            y: (img.y + img.height + appState.scrollY) * z + 10,
          };
        }
      }
    }
    const key = next ? `${next.imageId}:${Math.round(next.x)}:${Math.round(next.y)}` : "";
    if (key !== chipKey.current) {
      chipKey.current = key;
      setNoteChip(next);
    }
  };

  // ── Tuvaldeki görev kartları: bağlı öğelerin ekran konumu ──
  const [canvasView, setCanvasView] = useState<CanvasView | null>(null);
  const cardIdsRef = useRef<Set<string>>(new Set());
  const viewKey = useRef("");
  const trackCanvasView = useCallback(
    (appState: AppState, elements: readonly ExcalidrawElement[]) => {
      const busy =
        appState.editingTextElement ||
        appState.selectedElementsAreBeingDragged ||
        appState.isResizing ||
        appState.isRotating ||
        appState.viewModeEnabled ||
        appState.croppingElementId ||
        appState.newElement ||
        appState.multiElement;
      const selIds = new Set(Object.keys(appState.selectedElementIds).filter((id) => appState.selectedElementIds[id]));
      const want = cardIdsRef.current;
      const boxes = new Map<string, Box>();
      const selected: ExcalidrawElement[] = [];
      const doneIds: string[] = [];
      for (const el of elements) {
        if (el.isDeleted) continue;
        if (selIds.has(el.id)) selected.push(el);
        if (want.has(el.id)) boxes.set(el.id, { x: el.x, y: el.y, w: el.width, h: el.height });
        if (el.type === "image" && el.customData?.done) {
          doneIds.push(el.id);
          boxes.set(el.id, { x: el.x, y: el.y, w: el.width, h: el.height });
        }
      }
      // Tek öğe; ya da görsel + altındaki not grubu seçiliyse görsel
      let sel: ExcalidrawElement | undefined;
      if (!busy && selected.length === 1) sel = selected[0];
      else if (!busy && selected.length > 1) {
        const imgs = selected.filter((e) => e.type === "image");
        const g = imgs[0]?.groupIds[0];
        if (imgs.length === 1 && g && selected.every((e) => e.groupIds.includes(g))) sel = imgs[0];
      }
      const selectedId = sel?.id ?? null;
      if (sel) boxes.set(sel.id, { x: sel.x, y: sel.y, w: sel.width, h: sel.height });
      let key = `${doneIds.join(".")}|${Math.round(appState.scrollX)},${Math.round(appState.scrollY)},${appState.zoom.value},${selectedId}`;
      for (const [id, b] of boxes) key += `|${id}:${Math.round(b.x)},${Math.round(b.y)},${Math.round(b.w)}`;
      if (key === viewKey.current) return;
      viewKey.current = key;
      setCanvasView({
        scrollX: appState.scrollX,
        scrollY: appState.scrollY,
        zoom: appState.zoom.value,
        boxes,
        selectedId,
        selectedIsImage: sel?.type === "image",
        doneIds,
      });
    },
    [],
  );
  const onCardIds = useCallback(
    (ids: Set<string>) => {
      cardIdsRef.current = ids;
      if (api) trackCanvasView(api.getAppState(), api.getSceneElements());
    },
    [api, trackCanvasView],
  );

  /** Yapıştırılan görseller hafif yuvarlak köşeyle gelsin (Kenarlar'dan değiştirilebilir) */
  const softenImageCorners = (images: readonly NonDeleted<ExcalidrawImageElement>[]) => {
    if (!api) return;
    const radius = new Map(
      images.map((i) => [i.id, Math.round(Math.min(12, Math.max(4, Math.min(i.width, i.height) * 0.04)))]),
    );
    api.updateScene({
      elements: api
        .getSceneElementsIncludingDeleted()
        .map((el) =>
          radius.has(el.id) && !el.roundness
            ? newElementWith(el, { roundness: { type: ROUNDNESS.ADAPTIVE_RADIUS, value: radius.get(el.id)! } })
            : el,
        ),
      captureUpdate: CaptureUpdateAction.NEVER,
    });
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
    () => ({ boardId: board.id, projectId: meta?.project_id ?? null, api, selectedElementId, focusElement, describeElement }),
    [board.id, meta?.project_id, api, selectedElementId, focusElement, describeElement],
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
      // yazılar ilk açılışta küçük (S) boyutta başlasın
      appState: {
        currentItemFontSize: 16,
        // Seçim kutusu öğeye değmesi yeterli (Tercihler menüsünden değiştirilebilir, cihazda hatırlanır)
        boxSelectionMode: (localStorage.getItem(BOX_MODE_KEY) === "contain" ? "contain" : "overlap") as AppState["boxSelectionMode"],
        ...board.scene.appState,
        objectsSnapModeEnabled: localStorage.getItem(SNAP_KEY) !== "0",
        ...view,
      },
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
    <div className="board-page">
    <div className="board-canvas">
      <Excalidraw
        langCode="tr-TR"
        theme={theme}
        aiEnabled={false}
        initialData={initialData}
        onInitialize={setApi}
        isCollaborating={collab.peerCount > 0}
        onPointerUpdate={collab.onPointerUpdate}
        onChange={(elements, appState, files) => {
          sync.onChange(elements, appState, files);
          collab.onChange();
          if ((localStorage.getItem(SNAP_KEY) !== "0") !== appState.objectsSnapModeEnabled)
            localStorage.setItem(SNAP_KEY, appState.objectsSnapModeEnabled ? "1" : "0");
          // Hizaya oturunca kısa titreşim (destekleyen telefonlarda)
          if (appState.snapLines.length && !snapping.current) navigator.vibrate?.(6);
          snapping.current = appState.snapLines.length > 0;
          if (localStorage.getItem(BOX_MODE_KEY) !== appState.boxSelectionMode)
            localStorage.setItem(BOX_MODE_KEY, appState.boxSelectionMode);
          autoNote?.onChange(appState);
          trackSelection(appState, elements);
          trackNoteChip(appState, elements);
          trackCanvasView(appState, elements);
          setPanelOpen(appState.openSidebar?.name === PANEL);
          // Telefonda alt satırda özellik düğmeleri çıkınca "+ Görev" yer açsın
          setPropsShown(
            Object.values(appState.selectedElementIds).some(Boolean) ||
              !["selection", "lasso", "hand", "eraser", "laser"].includes(appState.activeTool.type),
          );
          rememberViewport(appState);
        }}
        onImagesInserted={(images) => {
          softenImageCorners(images);
          if (autoNoteEnabled) autoNote?.onImagesInserted(images);
          // Görsel diğer kişilerde de çabuk görünsün: Storage'a hemen yükle
          window.setTimeout(() => sync.save(), 400);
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
          <ClaudeStatusPill boardId={board.id} />
          <ExportButton boardName={boardName} projectName={project?.name ?? null} />
          <Sidebar.Trigger
            name={PANEL}
            tab="gorevler"
            icon={tasksIcon}
            title="Görevler ve notlar"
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
            {phone ? (
              <button className="et-icon-btn et-island-btn et-back-btn" aria-label="Projelere dön" onClick={() => navigate("/tahtalar")}>
                {backIcon}
              </button>
            ) : (
              <SidebarToggle />
            )}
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
                <Sidebar.TabTrigger tab="gorevler">
                  <span className="et-tab">
                    {tasksIcon} Görevler
                    {openTaskCount ? <span className="et-tab__count">{openTaskCount}</span> : null}
                  </span>
                </Sidebar.TabTrigger>
                <Sidebar.TabTrigger tab="notlar">
                  <span className="et-tab">
                    {notesIcon} Notlar{noteCount ? <span className="et-tab__count">{noteCount}</span> : null}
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
      {canvasView && <CanvasTasks view={canvasView} boardId={board.id} onIds={onCardIds} />}
      <BoardQuickAdd
        phone={phone}
        hidden={panelOpen || (phone && propsShown)}
        linkable={canvasView?.selectedIsImage ? canvasView.selectedId : null}
      />
      {noteChip && autoNote && (
        <button
          className="et-note-chip"
          style={{ left: noteChip.x, top: noteChip.y }}
          onClick={() => {
            autoNote.addNoteBelow(noteChip.imageId);
            setNoteChip(null);
          }}
        >
          {PlusIcon} Altına not ekle
        </button>
      )}
    </div>
    <BoardTabs projectId={meta?.project_id} boardId={board.id} status={sync.status} />
    </div>
    </BoardContext.Provider>
  );
}
