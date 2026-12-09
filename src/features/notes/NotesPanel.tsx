import { useEffect, useMemo, useRef, useState } from "react";
import { useMember } from "../../lib/workspace";
import { formatDateTime } from "../../lib/dates";
import { renderMarkdown } from "../../lib/markdown";
import { useNoteMutations, useNotes, type Note } from "../../lib/notesTasks";
import { useMembers } from "../../lib/queries";
import { errorText } from "../../lib/supabase";
import { isModKey } from "../../lib/platform";
import { ConfirmDialog } from "../../ui/Dialog";
import { toast } from "../../ui/toast";
import { DotsHorizontalIcon, LinkIcon, PlusIcon, TrashIcon, pencilIcon } from "../../ui/icons";
import { Menu, type MenuItem } from "../../ui/Menu";
import { useBoard } from "../boards/boardContext";

export function NotesPanel() {
  const { boardId, selectedElementId, describeElement } = useBoard();
  const notes = useNotes();
  const mut = useNoteMutations();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<{ elementId: string | null } | null>(null);

  const list = useMemo(
    () =>
      (notes.data ?? [])
        .filter((n) => n.board_id === boardId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [notes.data, boardId],
  );

  const selectedLabel = selectedElementId ? describeElement(selectedElementId) : null;

  return (
    <div className="et-panel">
      <div className="et-panel__actions">
        <button className="et-btn et-btn--sm" onClick={() => setDraft({ elementId: null })}>
          <span className="et-btn__icon">{PlusIcon}</span>
          Yeni not
        </button>
        {selectedElementId && (
          <button
            className="et-btn et-btn--sm et-btn--accent"
            title={selectedLabel ?? ""}
            onClick={() => setDraft({ elementId: selectedElementId })}
          >
            <span className="et-btn__icon">{LinkIcon}</span>
            Bu öğeye not ekle
          </button>
        )}
      </div>

      {draft && (
        <NoteEditor
          initial={{ title: "", body: "", element_id: draft.elementId }}
          onCancel={() => setDraft(null)}
          onSave={async (v) => {
            try {
              await mut.create.mutateAsync({ board_id: boardId, ...v });
              setDraft(null);
            } catch (err) {
              toast(errorText(err), "error");
            }
          }}
        />
      )}

      {notes.isLoading && <p className="et-muted et-panel__empty">Yükleniyor…</p>}
      {!notes.isLoading && list.length === 0 && !draft && (
        <p className="et-muted et-panel__empty">
          Bu tahtada henüz not yok. Tuvalde bir görsel seçip <b>Bu öğeye not ekle</b> diyebilirsiniz.
        </p>
      )}

      <div className="et-panel__list">
        {list.map((n) =>
          editingId === n.id ? (
            <NoteEditor
              key={n.id}
              initial={n}
              onCancel={() => setEditingId(null)}
              onSave={async (v) => {
                try {
                  await mut.update.mutateAsync({ id: n.id, ...v });
                  setEditingId(null);
                } catch (err) {
                  toast(errorText(err), "error");
                }
              }}
            />
          ) : (
            <NoteCard key={n.id} note={n} onEdit={() => setEditingId(n.id)} />
          ),
        )}
      </div>
    </div>
  );
}

function NoteCard({ note, onEdit }: { note: Note; onEdit: () => void }) {
  const { focusElement, describeElement, selectedElementId } = useBoard();
  const members = useMembers();
  const mut = useNoteMutations();
  const [menu, setMenu] = useState<HTMLElement | null>(null);
  const [confirm, setConfirm] = useState(false);
  const author = members.data?.find((m) => m.user_id === note.created_by);
  const linkLabel = note.element_id ? describeElement(note.element_id) : null;
  const html = useMemo(() => renderMarkdown(note.body), [note.body]);

  const items: MenuItem[] = [
    { label: "Düzenle", icon: pencilIcon, onSelect: onEdit },
    selectedElementId && selectedElementId !== note.element_id
      ? {
          label: "Seçili öğeye bağla",
          icon: LinkIcon,
          onSelect: () => mut.update.mutate({ id: note.id, element_id: selectedElementId }),
        }
      : null,
    note.element_id
      ? { label: "Bağlantıyı kaldır", icon: LinkIcon, onSelect: () => mut.update.mutate({ id: note.id, element_id: null }) }
      : null,
    { label: "Sil…", icon: TrashIcon, danger: true, onSelect: () => setConfirm(true) },
  ].filter(Boolean) as MenuItem[];

  return (
    <article className="et-note" onDoubleClick={onEdit}>
      <header className="et-note__head">
        {note.title ? <h3 className="et-note__title">{note.title}</h3> : <span />}
        <button className="et-icon-btn et-icon-btn--sm" aria-label="Not seçenekleri" onClick={(e) => setMenu(e.currentTarget)}>
          {DotsHorizontalIcon}
        </button>
      </header>
      {note.element_id && (
        <button
          className={"et-chip" + (linkLabel ? "" : " is-missing")}
          onClick={() => {
            if (!focusElement(note.element_id!)) toast("Bağlı öğe tuvalde bulunamadı (silinmiş olabilir)", "warning");
          }}
          title="Tuvalde göster"
        >
          <span className="et-chip__icon">{LinkIcon}</span>
          {linkLabel ?? "Silinmiş öğe"}
        </button>
      )}
      {note.body && <div className="et-md" dangerouslySetInnerHTML={{ __html: html }} />}
      <footer className="et-note__meta">
        {author?.display_name || author?.email || "—"} · {formatDateTime(note.created_at)}
        {note.updated_at !== note.created_at && " · düzenlendi"}
      </footer>
      {menu && <Menu anchor={menu} items={items} onClose={() => setMenu(null)} />}
      {confirm && (
        <ConfirmDialog
          title="Not silinsin mi?"
          message="Bu not kalıcı olarak silinecek."
          onClose={() => setConfirm(false)}
          onConfirm={() => mut.remove.mutate(note.id)}
        />
      )}
    </article>
  );
}

function NoteEditor({
  initial,
  onSave,
  onCancel,
}: {
  initial: Pick<Note, "title" | "body" | "element_id">;
  onSave: (v: Pick<Note, "title" | "body" | "element_id">) => void;
  onCancel: () => void;
}) {
  const { describeElement } = useBoard();
  const me = useMember();
  const [title, setTitle] = useState(initial.title);
  const [body, setBody] = useState(initial.body);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    (initial.title ? ref.current : ref.current?.form?.querySelector("input"))?.focus();
  }, [initial.title]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!title.trim() && !body.trim()) return onCancel();
    onSave({ title: title.trim(), body, element_id: initial.element_id });
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    // Excalidraw kısayollarına gitmesin
    e.stopPropagation();
    if (e.key === "Escape") onCancel();
    if (e.key === "Enter" && isModKey(e)) submit();
  };

  return (
    <form className="et-note et-note--editing" onSubmit={submit} onKeyDown={onKeyDown}>
      {initial.element_id && (
        <span className="et-chip">
          <span className="et-chip__icon">{LinkIcon}</span>
          {describeElement(initial.element_id) ?? "Silinmiş öğe"}
        </span>
      )}
      <input
        className="et-input et-note__title-input"
        placeholder="Başlık"
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
      />
      <textarea
        ref={ref}
        className="et-input et-textarea"
        placeholder={"Not (Markdown: **kalın**, - liste, # başlık)"}
        value={body}
        rows={5}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="et-note__editor-actions">
        <span className="et-muted et-note__hint">{me.display_name}</span>
        <button type="button" className="et-btn et-btn--sm" onClick={onCancel}>
          Vazgeç
        </button>
        <button className="et-btn et-btn--sm et-btn--primary" disabled={!title.trim() && !body.trim()}>
          Kaydet
        </button>
      </div>
    </form>
  );
}
