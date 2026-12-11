/**
 * Hızlı ekleme ayrıştırıcısı (Todoist tarzı):
 *   "yarın afiş taslağı #Kampanya @Ali"  →  başlık "afiş taslağı", tarih yarın, proje Kampanya, kişi Ali
 * Tanınanlar: bugün, yarın, öbür gün / yarından sonra, haftaya, gün adları (haftaya cuma),
 * #proje (çok kelimeli adlar dahil), @kişi (ad, ilk ad ya da e-posta başı).
 * Türkçe büyük/küçük harf ve ı/i, ş/s gibi farklar önemsenmez.
 */

export const fold = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/ş/g, "s")
    .replace(/ğ/g, "g")
    .replace(/ü/g, "u")
    .replace(/ö/g, "o")
    .replace(/ç/g, "c")
    .replace(/â/g, "a")
    .replace(/î/g, "i")
    .replace(/û/g, "u");

const WEEKDAYS: Record<string, number> = {
  pazartesi: 1,
  sali: 2,
  carsamba: 3,
  persembe: 4,
  cuma: 5,
  cumartesi: 6,
  pazar: 0,
};
// "yarına", "cumaya", "pazartesiye", "salıdan"… gibi ekler
const SUFFIXES = ["", "a", "e", "ya", "ye", "da", "de", "ta", "te", "ki", "ne", "na", "dan", "den", "ya kadar", "ye kadar"];

const matchWord = (token: string, base: string) => {
  const t = fold(token).replace(/[.,;:!?]+$/, "");
  if (!t.startsWith(base)) return false;
  return SUFFIXES.includes(t.slice(base.length));
};

export type ParseKind = "date" | "project" | "person";

export interface ParsedEntry<P, M> {
  title: string;
  /** YYYY-AA-GG */
  due?: string;
  dueLabel?: string;
  /** "bugün" yazıldıysa Bugün listesine de eklensin */
  today?: boolean;
  project?: P;
  person?: M;
}

const ymd = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Metindeki adlar arasından en uzun eşleşeni bul: "#web sitesi taslak" → "Web sitesi" */
function matchName<T>(rest: string, items: T[], names: (t: T) => string[]): { item: T; len: number } | null {
  const fr = fold(rest);
  let best: { item: T; len: number } | null = null;
  for (const it of items) {
    for (const n of names(it)) {
      const fn = fold(n.trim());
      if (!fn) continue;
      if (fr.startsWith(fn) && (fr.length === fn.length || /[\s.,;:!?]/.test(fr[fn.length]))) {
        if (!best || fn.length > best.len) best = { item: it, len: fn.length };
      }
    }
  }
  if (best) return best;
  // Tek kelimelik baş eşleşmesi: "#kamp" → "Kampanya" (yalnız tek aday varsa)
  const word = fr.split(/[\s.,;:!?]/)[0];
  if (word.length < 2) return null;
  const cands = items.filter((it) => names(it).some((n) => fold(n).startsWith(word)));
  return cands.length === 1 ? { item: cands[0], len: word.length } : null;
}

export function parseQuickAdd<P, M>(
  text: string,
  opts: {
    projects: P[];
    projectNames: (p: P) => string[];
    people: M[];
    personNames: (m: M) => string[];
    ignore?: Set<ParseKind>;
    now?: Date;
  },
): ParsedEntry<P, M> {
  const ignore = opts.ignore ?? new Set<ParseKind>();
  const now = opts.now ?? new Date();
  const out: ParsedEntry<P, M> = { title: text };
  let s = text;

  // #proje ve @kişi
  const takeTag = (sigil: "#" | "@") => {
    const re = sigil === "#" ? /(^|\s)#(\S[^#@]*)/ : /(^|\s)@(\S[^#@]*)/;
    const m = re.exec(s);
    if (!m) return null;
    const rest = m[2];
    const r =
      sigil === "#"
        ? matchName(rest, opts.projects, opts.projectNames)
        : matchName(rest, opts.people, opts.personNames);
    if (!r) return null;
    const start = m.index + m[1].length;
    s = s.slice(0, start) + s.slice(start + 1 + r.len);
    return r.item;
  };
  if (!ignore.has("project")) {
    const p = takeTag("#");
    if (p) out.project = p as P;
  }
  if (!ignore.has("person")) {
    const m = takeTag("@");
    if (m) out.person = m as M;
  }

  // Tarih sözcükleri
  if (!ignore.has("date")) {
    const tokens = s.split(/(\s+)/); // boşlukları koru
    const words = tokens.map((t, i) => ({ t, i })).filter((w) => w.t.trim());
    const drop = new Set<number>();
    let due: Date | undefined;
    let label = "";
    for (let k = 0; k < words.length && !due; k++) {
      const w = words[k];
      const next = words[k + 1];
      const f = fold(w.t);
      if (matchWord(w.t, "bugun")) {
        due = now;
        label = "bugün";
        out.today = true;
        drop.add(w.i);
      } else if (matchWord(w.t, "yarindan") && next && matchWord(next.t, "sonra")) {
        due = addDays(now, 2);
        label = "öbür gün";
        drop.add(w.i).add(next.i);
      } else if ((f === "obur" || f === "ertesi") && next && matchWord(next.t, "gun")) {
        due = addDays(now, 2);
        label = "öbür gün";
        drop.add(w.i).add(next.i);
      } else if (matchWord(w.t, "yarin")) {
        due = addDays(now, 1);
        label = "yarın";
        drop.add(w.i);
      } else if (matchWord(w.t, "haftaya") || (f === "gelecek" && next && matchWord(next.t, "hafta"))) {
        const span = f === "gelecek" ? 2 : 1;
        const after = words[k + span];
        const wd = after && Object.keys(WEEKDAYS).find((d) => matchWord(after.t, d));
        drop.add(w.i);
        if (span === 2) drop.add(next!.i);
        if (wd) {
          // gelecek haftanın o günü (hafta pazartesi başlar)
          const monday = addDays(now, -((now.getDay() + 6) % 7) + 7);
          due = addDays(monday, (WEEKDAYS[wd] + 6) % 7);
          label = "haftaya " + after.t.replace(/[.,;:!?]+$/, "");
          drop.add(after.i);
        } else {
          due = addDays(now, 7);
          label = "haftaya";
        }
      } else {
        const wd = Object.keys(WEEKDAYS).find((d) => matchWord(w.t, d));
        if (wd) {
          const diff = (WEEKDAYS[wd] - now.getDay() + 7) % 7;
          due = addDays(now, diff);
          label = diff === 0 ? "bugün" : w.t.replace(/[.,;:!?]+$/, "");
          drop.add(w.i);
        }
      }
    }
    if (due) {
      out.due = ymd(due);
      out.dueLabel = label;
      s = tokens.filter((_, i) => !drop.has(i)).join("");
    }
  }

  const cleaned = s.replace(/\s+/g, " ").trim();
  out.title = cleaned || text.trim();
  return out;
}
