// Görsel yapıştırılınca altına otomatik not kutusu.
// Her görselin altına (sola hizalı, görselle aynı genişlikte) bir metin kutusu açılır ve
// imleç içine konur. Boş bırakılırsa (Esc / başka yere tıklama) Excalidraw kutuyu siler.
// Birden çok görselde kutular sırayla açılır: Esc o görseli atlayıp sonrakine geçer,
// başka yere tıklamak kalanları iptal eder.
import { CaptureUpdateAction, newElementWith } from "@excalidraw/excalidraw";
import type { AppState, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { newTextElement } from "@excalidraw/element";
import { randomId } from "@excalidraw/common";
import type {
  ExcalidrawElement,
  ExcalidrawImageElement,
  ExcalidrawTextElement,
  NonDeleted,
} from "@excalidraw/element/types";

const GAP = 12; // görsel ile not arasındaki boşluk (sahne birimi, zoom'a göre bölünür)

interface Pending {
  imageId: string;
  textId: string;
  groupId: string;
}

export class AutoNoteController {
  private queue: string[] = []; // sıradaki görsel kimlikleri
  private current: Pending | null = null;
  private lastKey: string | null = null;
  private wasEditing = false;

  constructor(private api: ExcalidrawImperativeAPI) {}

  /** Excalidraw onImagesInserted'dan çağrılır */
  onImagesInserted(images: readonly NonDeleted<ExcalidrawImageElement>[]) {
    // soldan sağa, yukarıdan aşağıya
    const ids = [...images].sort((a, b) => a.y - b.y || a.x - b.x).map((i) => i.id);
    this.queue.push(...ids);
    if (!this.current) {
      // Excalidraw'ın "finalize" işlemi bitsin, sonra başla
      window.setTimeout(() => this.next(), 0);
    }
  }

  /** Esc tuşu not kutusundayken basıldı mı (sonraki görsele geç) */
  onKeyDown = (e: KeyboardEvent) => {
    this.lastKey = e.key;
  };

  /** Excalidraw onChange'den çağrılır: düzenleme bitti mi? */
  onChange(appState: AppState) {
    if (!this.current) return;
    const editingId = appState.editingTextElement?.id ?? null;
    if (editingId === this.current.textId) {
      this.wasEditing = true;
      return;
    }
    if (!this.wasEditing) return; // henüz düzenleme başlamadı

    // Düzenleme bitti
    const done = this.current;
    this.current = null;
    this.wasEditing = false;
    const text = this.api
      .getSceneElementsIncludingDeleted()
      .find((el) => el.id === done.textId) as ExcalidrawTextElement | undefined;
    if (!text || text.isDeleted) this.ungroup(done);

    const viaEscape = this.lastKey === "Escape";
    this.lastKey = null;
    if (viaEscape) {
      window.setTimeout(() => this.next(), 0);
    } else if (!text || text.isDeleted) {
      // boş bırakıp başka yere tıkladı: kalanları iptal et
      this.queue = [];
    } else {
      // yazıp bitirdi (ör. başka yere tıkladı): sıradakine geç
      window.setTimeout(() => this.next(), 0);
    }
  }

  /** "Altına not ekle": seçili görselin altına not kutusu aç (sonradan ekleme) */
  addNoteBelow(imageId: string) {
    this.queue = [imageId];
    this.current = null;
    this.wasEditing = false;
    this.next();
  }

  cancel() {
    this.queue = [];
    this.current = null;
    this.wasEditing = false;
  }

  private next() {
    if (this.api.isDestroyed) return;
    const elements = this.api.getSceneElementsIncludingDeleted();
    let image: NonDeleted<ExcalidrawImageElement> | undefined;
    while (!image && this.queue.length) {
      const id = this.queue.shift()!;
      const el = elements.find((e) => e.id === id);
      if (el && !el.isDeleted && el.type === "image") image = el as NonDeleted<ExcalidrawImageElement>;
    }
    if (!image) return;
    this.openNoteFor(image, elements);
  }

  private openNoteFor(image: NonDeleted<ExcalidrawImageElement>, elements: readonly ExcalidrawElement[]) {
    const appState = this.api.getAppState();
    const zoom = appState.zoom.value;
    const groupId = randomId();
    // Yazı görselin genişliğine göre: satıra ~24 harf sığacak, okunur boyut (küçük görselde en az seçili boyut)
    const fontSize = Math.round(Math.min(160, Math.max(appState.currentItemFontSize, image.width / 24)));
    const text = newTextElement({
      x: image.x,
      y: image.y + image.height + GAP / Math.max(zoom, 0.1),
      text: "",
      fontSize,
      fontFamily: appState.currentItemFontFamily,
      textAlign: "left",
      verticalAlign: "top",
      strokeColor: appState.currentItemStrokeColor,
      opacity: 100,
      roughness: 0,
      autoResize: false,
      groupIds: [...image.groupIds, groupId],
      frameId: image.frameId,
    });
    // görsel genişliğinde, satır kaydırmalı metin
    const textEl = { ...text, width: Math.max(image.width, 40) } as NonDeleted<ExcalidrawTextElement>;

    const nextElements = elements.map((el) =>
      el.id === image.id ? newElementWith(el, { groupIds: [...el.groupIds, groupId] }) : el,
    );
    this.api.updateScene({
      elements: [...nextElements, textEl],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    this.current = { imageId: image.id, textId: textEl.id, groupId };
    this.wasEditing = false;
    // updateScene bir sonraki çizimde uygulanır; ardından düzenlemeyi başlat
    requestAnimationFrame(() => {
      if (this.api.isDestroyed) return;
      const latest = this.api
        .getSceneElementsIncludingDeleted()
        .find((el) => el.id === textEl.id) as NonDeleted<ExcalidrawTextElement> | undefined;
      if (!latest) {
        this.current = null;
        return;
      }
      this.api.startTextEditing({
        sceneX: latest.x,
        sceneY: latest.y,
        insertAtParentCenter: false,
        textElement: latest,
      });
    });
  }

  /** Not boş kaldıysa görseli gruptan çıkar */
  private ungroup(p: Pending) {
    const elements = this.api.getSceneElementsIncludingDeleted();
    const image = elements.find((el) => el.id === p.imageId);
    if (!image || !image.groupIds.includes(p.groupId)) return;
    this.api.updateScene({
      elements: elements.map((el) =>
        el.id === p.imageId
          ? newElementWith(el, { groupIds: el.groupIds.filter((g) => g !== p.groupId) })
          : el,
      ),
      captureUpdate: CaptureUpdateAction.NEVER,
    });
  }
}
