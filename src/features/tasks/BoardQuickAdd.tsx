import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useMember } from "../../lib/workspace";
import { useMyDayMutations, useTaskMutations } from "../../lib/notesTasks";
import { errorText } from "../../lib/supabase";
import { toast } from "../../ui/toast";
import { CloseIcon, LinkIcon, PlusIcon, sunIcon } from "../../ui/icons";
import { useBoard } from "../boards/boardContext";

export const QUICK_TASK_KEY = "g";

const isTyping = (t: EventTarget | null) => {
  const el = t as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName);
};

/**
 * Tahtadayken hızlı görev: bilgisayarda sağ altta küçük kutu (G kısayolu),
 * telefonda yuvarlak "+ Görev" düğmesi. Görev bu tahtaya ve bana atanır,
 * böylece Görevler ve Bugün ekranlarında da aynı projenin altında görünür.
 */
export function BoardQuickAdd({ phone, hidden, linkable }: { phone: boolean; hidden: boolean; linkable: string | null }) {
  const { boardId, describeElement } = useBoard();
  const me = useMember();
  const mut = useTaskMutations();
  const dayMut = useMyDayMutations();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [today, setToday] = useState(false);
  const [link, setLink] = useState(true);
  const [added, setAdded] = useState(0);
  const [last, setLast] = useState<string | null>(null);
  useEffect(() => {
    if (!last) return;
    const t = window.setTimeout(() => setLast(null), 2600);
    return () => window.clearTimeout(t);
  }, [last, added]);
  const input = useRef<HTMLInputElement>(null);
  const textRef = useRef("");
  textRef.current = text;
  const touchedInside = useRef(0);

  /** Aç ve hemen odaklan: aynı dokunuşun içinde olmalı ki iPhone klavyeyi açsın */
  const openNow = () => {
    flushSync(() => setOpen(true));
    input.current?.focus();
  };

  // G: kutuyu aç (yazı yazarken değil)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== QUICK_TASK_KEY || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (isTyping(e.target) || document.querySelector(".excalidraw-wysiwyg, .et-dialog")) return;
      e.preventDefault();
      e.stopPropagation();
      openNow();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, []);

  useEffect(() => {
    if (open) requestAnimationFrame(() => input.current?.focus());
  }, [open]);

  if (hidden) return null;

  const linkTo = link ? linkable : null;
  const close = () => {
    setOpen(false);
    setText("");
  };

  const add = async (closeAfter = false) => {
    const title = textRef.current.trim();
    if (!title) return;
    setText("");
    if (closeAfter) setOpen(false);
    try {
      const t = await mut.create.mutateAsync({ title, board_id: boardId, element_id: linkTo, assignee_id: me.user_id });
      if (today) dayMut.add.mutate(t.id);
      setAdded((n) => n + 1);
      const msg = today ? `Eklendi · Bugün listende: ${title}` : `Eklendi: ${title}`;
      if (closeAfter) toast("✓ " + msg);
      else setLast(msg);
    } catch (err) {
      toast(errorText(err), "error");
    }
    if (!closeAfter) input.current?.focus();
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void add();
  };

  if (!open) {
    return phone ? (
      <button className="et-qtask-fab" onClick={openNow} aria-label="Görev ekle">
        {PlusIcon}
        <span>Görev</span>
      </button>
    ) : (
      <button className="et-qtask-pill" onClick={openNow} title="Görev ekle (G)">
        {PlusIcon}
        <span>Görev ekle</span>
        <kbd>G</kbd>
      </button>
    );
  }

  return (
    <form
      className={"et-qtask" + (phone ? " is-phone" : "")}
      onSubmit={submit}
      onPointerDown={(e) => {
        e.stopPropagation();
        touchedInside.current = Date.now();
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") close();
      }}
    >
      <div className="et-qtask__row">
        <button
          type="submit"
          className={"et-qtask__plus" + (added ? " is-bump" : "")}
          key={added}
          aria-label="Ekle"
          disabled={!text.trim()}
        >
          {PlusIcon}
        </button>
        <input
          ref={input}
          value={text}
          placeholder="Bu tahta için görev yaz, Enter"
          enterKeyHint="done"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => {
            // Kutunun içindeki bir düğmeye dokunulduysa bir şey yapma
            window.setTimeout(() => {
              if (Date.now() - touchedInside.current < 450) return;
              if (document.activeElement?.closest(".et-qtask")) return;
              // Telefonda klavyenin "Bitti" (✓) düğmesi: yazılanı ekle ve kapat
              if (phone && textRef.current.trim()) void add(true);
              else if (!textRef.current.trim()) setOpen(false);
            }, 150);
          }}
        />
        {phone && text.trim() && (
          <button type="submit" className="et-qtask__go">
            Ekle
          </button>
        )}
        <button type="button" className="et-icon-btn" aria-label="Kapat" onClick={close}>
          {CloseIcon}
        </button>
      </div>
      <div className="et-qtask__opts">
        <button
          type="button"
          className={"et-qtask__chip" + (today ? " is-on" : "")}
          aria-pressed={today}
          onClick={() => setToday((v) => !v)}
        >
          <span className="et-qtask__ic">{sunIcon}</span> Bugün
        </button>
        {linkable && (
          <button
            type="button"
            className={"et-qtask__chip" + (link ? " is-on" : "")}
            aria-pressed={link}
            onClick={() => setLink((v) => !v)}
            title="Görev seçili öğenin yanında da görünsün"
          >
            <span className="et-qtask__ic">{LinkIcon}</span> {describeElement(linkable) ?? "Seçili öğe"}
          </button>
        )}
        {last ? (
          <span className="et-qtask__hint is-ok" key={added} role="status">
            ✓ {last}
          </span>
        ) : (
          <span className="et-qtask__hint">Bana atanır · Görevler'de görünür</span>
        )}
      </div>
    </form>
  );
}
