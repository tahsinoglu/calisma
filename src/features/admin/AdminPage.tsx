import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { errorText, supabase } from "../../lib/supabase";
import { useAuth } from "../../lib/auth";
import { Logo } from "../../ui/Logo";
import { toast } from "../../ui/toast";
import "./admin.css";

/*
 * Gizli yönetici paneli (/yonetim). Sitede bağlantısı yoktur.
 * Yalnız app_admins tablosundaki kullanıcı veri görür; diğerlerine "sayfa bulunamadı" gösterilir.
 * Veriler admin_* SQL fonksiyonlarından gelir (supabase/migrations/20261218000015_yonetim.sql).
 */

async function rpc<T>(fn: string, args?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args);
  if (error) throw error;
  return data as T;
}

interface Overview {
  users: number;
  users_7d: number;
  users_30d: number;
  active_7d: number;
  active_today: number;
  workspaces: number;
  projects: number;
  boards: number;
  tasks: number;
  tasks_done: number;
  notes: number;
  images: number;
  claude: number;
  push_devices: number;
  push_users: number;
  days: { d: string; signups: number; boards: number; tasks: number; active: number }[];
}
interface AdminUser {
  user_id: string;
  email: string;
  display_name: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  last_activity: string | null;
  confirmed: boolean;
  is_admin: boolean;
  workspaces: number;
  projects: number;
  boards: number;
  tasks: number;
  notes: number;
  images: number;
  devices: number;
}
interface Activity {
  kind: "signup" | "workspace" | "project" | "board" | "task" | "note" | "claude";
  at: string;
  user_id: string | null;
  who: string | null;
  what: string | null;
  place: string | null;
}
interface Settings {
  notify_signup: boolean;
  notify_email: string | null;
  mail_from: string | null;
  has_key: boolean;
  key_hint: string | null;
  last_mail_at: string | null;
  last_mail_status: string | null;
}

/* ───────── yardımcılar ───────── */
const DATE = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", year: "numeric" });
const DATETIME = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
function ago(iso: string | null | undefined): string {
  if (!iso) return "—";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "az önce";
  if (s < 3600) return `${Math.floor(s / 60)} dk önce`;
  if (s < 86400) return `${Math.floor(s / 3600)} sa önce`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} gün önce`;
  return DATE.format(new Date(iso));
}
const fullDate = (iso: string | null | undefined) => (iso ? DATETIME.format(new Date(iso)) : "—");
const nameOf = (u: { display_name: string | null; email: string }) => u.display_name || u.email.split("@")[0];
const initials = (s: string) =>
  s
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/* ───────── kapı ───────── */
export function AdminPage() {
  const { session } = useAuth();
  const isAdmin = useQuery({
    queryKey: ["admin", "is", session?.user.id],
    queryFn: () => rpc<boolean>("is_app_admin"),
    staleTime: Infinity,
  });
  useEffect(() => {
    document.title = "Yönetim · musved";
    return () => {
      document.title = "musved";
    };
  }, []);

  if (isAdmin.isLoading) return <div className="ad-gate">Yükleniyor…</div>;
  if (!isAdmin.data)
    return (
      <div className="ad-gate">
        <p className="ad-gate__big">404</p>
        <p>Aradığın sayfa bulunamadı.</p>
        <Link to="/" className="ad-btn">
          Ana sayfaya dön
        </Link>
      </div>
    );

  return (
    <div className="ad">
      <header className="ad-head">
        <div className="ad-head__in">
          <Link to="/yonetim" className="ad-head__brand">
            <Logo /> <span>Yönetim</span>
          </Link>
          <nav className="ad-tabs">
            <NavLink to="/yonetim" end>
              Genel bakış
            </NavLink>
            <NavLink to="/yonetim/kullanicilar">Kullanıcılar</NavLink>
            <NavLink to="/yonetim/hareketler">Hareketler</NavLink>
            <NavLink to="/yonetim/ayarlar">Ayarlar</NavLink>
          </nav>
          <Link to="/" className="ad-head__app">
            Uygulamaya dön →
          </Link>
        </div>
      </header>
      <main className="ad-main">
        <Routes>
          <Route index element={<OverviewView />} />
          <Route path="kullanicilar" element={<UsersView />} />
          <Route path="kullanici/:id" element={<UserView />} />
          <Route path="hareketler" element={<ActivityView />} />
          <Route path="ayarlar" element={<SettingsView />} />
          <Route path="*" element={<OverviewView />} />
        </Routes>
      </main>
    </div>
  );
}

function Loading({ q }: { q: { isLoading: boolean; error: unknown } }) {
  if (q.isLoading) return <p className="ad-muted">Yükleniyor…</p>;
  if (q.error) return <p className="ad-error">{errorText(q.error)}</p>;
  return null;
}

/* ───────── genel bakış ───────── */
function OverviewView() {
  const q = useQuery({ queryKey: ["admin", "overview"], queryFn: () => rpc<Overview>("admin_overview") });
  const users = useQuery({ queryKey: ["admin", "users"], queryFn: () => rpc<AdminUser[]>("admin_users") });
  const o = q.data;
  if (!o) return <Loading q={q} />;
  const tiles: [string, number | string, string?][] = [
    ["Kullanıcı", o.users, `+${o.users_7d} bu hafta · +${o.users_30d} 30 günde`],
    ["Aktif (7 gün)", o.active_7d, `Bugün çalışan: ${o.active_today}`],
    ["Ekip", o.workspaces],
    ["Proje", o.projects],
    ["Tahta", o.boards],
    ["Görev", o.tasks, `${o.tasks_done} tamamlandı`],
    ["Not", o.notes],
    ["Görsel", o.images],
    ["Claude'a gönderim", o.claude],
    ["Bildirim cihazı", o.push_devices, `${o.push_users} kişi`],
  ];
  const recent = (users.data ?? []).slice(0, 6);
  return (
    <>
      <h1 className="ad-h1">Genel bakış</h1>
      <div className="ad-tiles">
        {tiles.map(([label, n, sub]) => (
          <div key={label} className="ad-tile">
            <span className="ad-tile__label">{label}</span>
            <span className="ad-tile__n">{n}</span>
            {sub && <span className="ad-tile__sub">{sub}</span>}
          </div>
        ))}
      </div>
      <div className="ad-grid2">
        <section className="ad-card">
          <h2 className="ad-h2">Son 30 gün · yeni kayıt</h2>
          <Bars days={o.days} field="signups" />
        </section>
        <section className="ad-card">
          <h2 className="ad-h2">Son 30 gün · çalışan kişi</h2>
          <Bars days={o.days} field="active" />
        </section>
        <section className="ad-card">
          <h2 className="ad-h2">Son 30 gün · açılan tahta</h2>
          <Bars days={o.days} field="boards" />
        </section>
        <section className="ad-card">
          <h2 className="ad-h2">Son 30 gün · eklenen görev</h2>
          <Bars days={o.days} field="tasks" />
        </section>
      </div>
      <section className="ad-card">
        <div className="ad-card__head">
          <h2 className="ad-h2">Son kaydolanlar</h2>
          <Link to="/yonetim/kullanicilar" className="ad-link">
            Tümü →
          </Link>
        </div>
        <div className="ad-list">
          {recent.map((u) => (
            <Link key={u.user_id} to={`/yonetim/kullanici/${u.user_id}`} className="ad-list__row">
              <Avatar s={nameOf(u)} />
              <span className="ad-list__main">
                <b>{nameOf(u)}</b>
                <span className="ad-muted">{u.email}</span>
              </span>
              <span className="ad-muted">{ago(u.created_at)}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}

function Bars({ days, field }: { days: Overview["days"]; field: "signups" | "boards" | "tasks" | "active" }) {
  const max = Math.max(1, ...days.map((d) => d[field]));
  const total = days.reduce((a, d) => a + d[field], 0);
  return (
    <div className="ad-bars-wrap">
      <span className="ad-bars__total">{total}</span>
      <div className="ad-bars" role="img" aria-label={`Toplam ${total}`}>
        {days.map((d) => (
          <span key={d.d} className="ad-bars__col" title={`${DATE.format(new Date(d.d))}: ${d[field]}`}>
            <span className="ad-bars__bar" style={{ height: `${(d[field] / max) * 100}%` }} />
          </span>
        ))}
      </div>
      <div className="ad-bars__axis">
        <span>{DATE.format(new Date(days[0]!.d))}</span>
        <span>Bugün</span>
      </div>
    </div>
  );
}

function Avatar({ s }: { s: string }) {
  let h = 0;
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span className="ad-avatar" style={{ background: `hsl(${h} 55% 88%)`, color: `hsl(${h} 45% 32%)` }}>
      {initials(s)}
    </span>
  );
}

/* ───────── kullanıcılar ───────── */
type SortKey = "created_at" | "last_activity" | "boards" | "tasks" | "notes" | "projects";
function UsersView() {
  const q = useQuery({ queryKey: ["admin", "users"], queryFn: () => rpc<AdminUser[]>("admin_users") });
  const nav = useNavigate();
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("created_at");
  const rows = useMemo(() => {
    const s = search.trim().toLocaleLowerCase("tr");
    const list = (q.data ?? []).filter(
      (u) => !s || u.email.toLowerCase().includes(s) || (u.display_name ?? "").toLocaleLowerCase("tr").includes(s),
    );
    const val = (u: AdminUser) => {
      const v = u[sort];
      return typeof v === "number" ? v : v ? new Date(v).getTime() : 0;
    };
    return [...list].sort((a, b) => val(b) - val(a));
  }, [q.data, search, sort]);

  const exportCsv = () => {
    const head = ["Ad", "E-posta", "Kayıt", "Son giriş", "Son hareket", "Ekip", "Proje", "Tahta", "Görev", "Not", "Görsel", "Cihaz"];
    const lines = rows.map((u) =>
      [
        u.display_name ?? "",
        u.email,
        fullDate(u.created_at),
        fullDate(u.last_sign_in_at),
        fullDate(u.last_activity),
        u.workspaces,
        u.projects,
        u.boards,
        u.tasks,
        u.notes,
        u.images,
        u.devices,
      ]
        .map((c) => `"${String(c).replace(/"/g, '""')}"`)
        .join(";"),
    );
    const blob = new Blob(["﻿" + [head.join(";"), ...lines].join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `musved-kullanicilar-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const th = (k: SortKey, label: string) => (
    <th className={"is-num is-sort" + (sort === k ? " is-active" : "")} onClick={() => setSort(k)}>
      {label}
      {sort === k ? " ↓" : ""}
    </th>
  );

  return (
    <>
      <div className="ad-titlebar">
        <h1 className="ad-h1">
          Kullanıcılar <span className="ad-count">{q.data?.length ?? ""}</span>
        </h1>
        <div className="ad-titlebar__actions">
          <input
            className="ad-input"
            placeholder="Ara: ad veya e-posta"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button className="ad-btn ad-btn--ghost" onClick={exportCsv} disabled={!rows.length}>
            Excel'e aktar
          </button>
        </div>
      </div>
      <Loading q={q} />
      {q.data && (
        <div className="ad-card ad-card--flush">
          <div className="ad-tablewrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Kullanıcı</th>
                  <th className={"is-sort" + (sort === "created_at" ? " is-active" : "")} onClick={() => setSort("created_at")}>
                    Kayıt{sort === "created_at" ? " ↓" : ""}
                  </th>
                  <th
                    className={"is-sort" + (sort === "last_activity" ? " is-active" : "")}
                    onClick={() => setSort("last_activity")}
                  >
                    Son hareket{sort === "last_activity" ? " ↓" : ""}
                  </th>
                  <th className="is-num">Ekip</th>
                  {th("projects", "Proje")}
                  {th("boards", "Tahta")}
                  {th("tasks", "Görev")}
                  {th("notes", "Not")}
                  <th className="is-num">Cihaz</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => (
                  <tr key={u.user_id} onClick={() => nav(`/yonetim/kullanici/${u.user_id}`)}>
                    <td>
                      <span className="ad-user">
                        <Avatar s={nameOf(u)} />
                        <span className="ad-list__main">
                          <b>
                            {nameOf(u)}
                            {u.is_admin && <span className="ad-badge">yönetici</span>}
                            {!u.confirmed && <span className="ad-badge ad-badge--warn">doğrulanmadı</span>}
                          </b>
                          <span className="ad-muted">{u.email}</span>
                        </span>
                      </span>
                    </td>
                    <td title={fullDate(u.created_at)}>{ago(u.created_at)}</td>
                    <td title={fullDate(u.last_activity)}>{ago(u.last_activity)}</td>
                    <td className="is-num">{u.workspaces}</td>
                    <td className="is-num">{u.projects}</td>
                    <td className="is-num">{u.boards}</td>
                    <td className="is-num">{u.tasks}</td>
                    <td className="is-num">{u.notes}</td>
                    <td className="is-num">{u.devices || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}

/* ───────── kullanıcı ayrıntısı ───────── */
interface Detail {
  user: { user_id: string; email: string; display_name: string | null; created_at: string; last_sign_in_at: string | null; confirmed: boolean } | null;
  workspaces: {
    id: string;
    name: string;
    role: string;
    created_at: string;
    owner: string | null;
    members: { email: string; role: string }[];
    projects: {
      id: string;
      name: string;
      created_at: string;
      archived: boolean;
      by: string | null;
      tasks: number;
      tasks_done: number;
      boards: {
        id: string;
        name: string;
        created_at: string;
        updated_at: string;
        archived: boolean;
        by: string | null;
        elements: number;
        images: number;
        notes: number;
        tasks: number;
      }[];
    }[];
  }[];
  tasks: { id: string; title: string; status: string; created_at: string; due_at: string | null; project: string | null; board: string | null }[];
  notes: { id: string; title: string | null; body: string | null; created_at: string; board: string | null }[];
  devices: { user_agent: string | null; created_at: string; last_used_at: string | null }[];
}

function device(ua: string | null): string {
  if (!ua) return "Bilinmeyen cihaz";
  if (/iPhone/.test(ua)) return "iPhone";
  if (/iPad/.test(ua)) return "iPad";
  if (/Android/.test(ua)) return "Android";
  if (/Macintosh/.test(ua)) return "Mac";
  if (/Windows/.test(ua)) return "Windows";
  return "Diğer";
}

function UserView() {
  const { id = "" } = useParams();
  const q = useQuery({ queryKey: ["admin", "user", id], queryFn: () => rpc<Detail>("admin_user_detail", { p_user: id }) });
  const d = q.data;
  if (!d) return <Loading q={q} />;
  if (!d.user) return <p className="ad-muted">Kullanıcı bulunamadı (silinmiş olabilir).</p>;
  const u = d.user;
  const boards = d.workspaces.flatMap((w) => w.projects.flatMap((p) => p.boards));
  return (
    <>
      <Link to="/yonetim/kullanicilar" className="ad-link">
        ← Kullanıcılar
      </Link>
      <div className="ad-profile">
        <Avatar s={u.display_name || u.email} />
        <div>
          <h1 className="ad-h1">{u.display_name || u.email.split("@")[0]}</h1>
          <p className="ad-muted">
            {u.email}
            {!u.confirmed && <span className="ad-badge ad-badge--warn">doğrulanmadı</span>}
          </p>
        </div>
      </div>
      <div className="ad-tiles ad-tiles--small">
        <div className="ad-tile">
          <span className="ad-tile__label">Kayıt</span>
          <span className="ad-tile__v">{fullDate(u.created_at)}</span>
        </div>
        <div className="ad-tile">
          <span className="ad-tile__label">Son giriş</span>
          <span className="ad-tile__v">{fullDate(u.last_sign_in_at)}</span>
        </div>
        <div className="ad-tile">
          <span className="ad-tile__label">Tahta</span>
          <span className="ad-tile__v">{boards.length}</span>
        </div>
        <div className="ad-tile">
          <span className="ad-tile__label">Eklediği görev</span>
          <span className="ad-tile__v">{d.tasks.length}</span>
        </div>
        <div className="ad-tile">
          <span className="ad-tile__label">Bildirim cihazı</span>
          <span className="ad-tile__v">{d.devices.length ? d.devices.map((x) => device(x.user_agent)).join(", ") : "Yok"}</span>
        </div>
      </div>

      <h2 className="ad-h2 ad-h2--section">Ekipler, projeler ve tahtalar</h2>
      {d.workspaces.length === 0 && <p className="ad-muted">Hiçbir ekipte değil.</p>}
      {d.workspaces.map((w) => (
        <section key={w.id} className="ad-card">
          <div className="ad-card__head">
            <h3 className="ad-h3">
              {w.name} <span className="ad-badge">{w.role === "admin" ? "yönetici" : "üye"}</span>
            </h3>
            <span className="ad-muted">
              Kuran: {w.owner ?? "—"} · {DATE.format(new Date(w.created_at))}
            </span>
          </div>
          <p className="ad-members">
            {w.members.map((m) => (
              <span key={m.email} className="ad-chip">
                {m.email}
                {m.role === "admin" ? " ★" : ""}
              </span>
            ))}
          </p>
          {w.projects.length === 0 && <p className="ad-muted">Proje yok.</p>}
          {w.projects.map((p) => (
            <div key={p.id} className="ad-project">
              <div className="ad-project__head">
                <b>
                  📁 {p.name}
                  {p.archived && <span className="ad-badge">arşiv</span>}
                </b>
                <span className="ad-muted">
                  {p.by ?? "—"} · {DATE.format(new Date(p.created_at))} · görev {p.tasks_done}/{p.tasks}
                </span>
              </div>
              {p.boards.length > 0 && (
                <div className="ad-tablewrap">
                  <table className="ad-table ad-table--compact">
                    <thead>
                      <tr>
                        <th>Tahta</th>
                        <th>Açan</th>
                        <th>Açılış</th>
                        <th>Son düzenleme</th>
                        <th className="is-num">Öğe</th>
                        <th className="is-num">Görsel</th>
                        <th className="is-num">Not</th>
                        <th className="is-num">Görev</th>
                      </tr>
                    </thead>
                    <tbody>
                      {p.boards.map((b) => (
                        <tr key={b.id}>
                          <td>
                            {b.name}
                            {b.archived && <span className="ad-badge">arşiv</span>}
                          </td>
                          <td className="ad-muted">{b.by ?? "—"}</td>
                          <td>{fullDate(b.created_at)}</td>
                          <td title={fullDate(b.updated_at)}>{ago(b.updated_at)}</td>
                          <td className="is-num">{b.elements}</td>
                          <td className="is-num">{b.images}</td>
                          <td className="is-num">{b.notes}</td>
                          <td className="is-num">{b.tasks}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ))}
        </section>
      ))}

      <div className="ad-grid2">
        <section className="ad-card">
          <h2 className="ad-h2">Eklediği son görevler</h2>
          {d.tasks.length === 0 && <p className="ad-muted">Yok.</p>}
          <div className="ad-list">
            {d.tasks.map((t) => (
              <div key={t.id} className="ad-list__row ad-list__row--static">
                <span className={"ad-dot" + (t.status === "done" ? " is-done" : "")} />
                <span className="ad-list__main">
                  <span className={t.status === "done" ? "ad-strike" : ""}>{t.title}</span>
                  <span className="ad-muted">{[t.project, t.board].filter(Boolean).join(" · ") || "—"}</span>
                </span>
                <span className="ad-muted">{ago(t.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
        <section className="ad-card">
          <h2 className="ad-h2">Yazdığı son notlar</h2>
          {d.notes.length === 0 && <p className="ad-muted">Yok.</p>}
          <div className="ad-list">
            {d.notes.map((n) => (
              <div key={n.id} className="ad-list__row ad-list__row--static">
                <span className="ad-list__main">
                  <span>{n.title || n.body || "(boş)"}</span>
                  <span className="ad-muted">{n.board ?? "—"}</span>
                </span>
                <span className="ad-muted">{ago(n.created_at)}</span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}

/* ───────── hareketler ───────── */
const KIND: Record<Activity["kind"], [string, string]> = {
  signup: ["🎉", "kaydoldu"],
  workspace: ["👥", "ekip kurdu"],
  project: ["📁", "proje açtı"],
  board: ["🖼️", "tahta açtı"],
  task: ["✅", "görev ekledi"],
  note: ["📝", "not yazdı"],
  claude: ["🤖", "Claude'a gönderdi"],
};
function ActivityView() {
  const q = useQuery({ queryKey: ["admin", "activity"], queryFn: () => rpc<Activity[]>("admin_activity", { p_limit: 300 }) });
  const [kind, setKind] = useState<Activity["kind"] | "all">("all");
  const rows = (q.data ?? []).filter((a) => kind === "all" || a.kind === kind);
  return (
    <>
      <h1 className="ad-h1">Hareketler</h1>
      <div className="ad-chips">
        <button className={kind === "all" ? "is-on" : ""} onClick={() => setKind("all")}>
          Tümü
        </button>
        {(Object.keys(KIND) as Activity["kind"][]).map((k) => (
          <button key={k} className={kind === k ? "is-on" : ""} onClick={() => setKind(k)}>
            {KIND[k][0]} {KIND[k][1]}
          </button>
        ))}
      </div>
      <Loading q={q} />
      <section className="ad-card ad-card--flush">
        <div className="ad-feed">
          {rows.map((a, i) => (
            <div key={i} className="ad-feed__row">
              <span className="ad-feed__icon">{KIND[a.kind][0]}</span>
              <span className="ad-feed__text">
                {a.user_id ? (
                  <Link to={`/yonetim/kullanici/${a.user_id}`} className="ad-link">
                    {a.who ?? "?"}
                  </Link>
                ) : (
                  <b>{a.who ?? "?"}</b>
                )}{" "}
                {KIND[a.kind][1]}
                {a.what && (
                  <>
                    : <b>{a.what}</b>
                  </>
                )}
                {a.place && <span className="ad-muted"> · {a.place}</span>}
              </span>
              <span className="ad-muted" title={fullDate(a.at)}>
                {ago(a.at)}
              </span>
            </div>
          ))}
          {q.data && rows.length === 0 && <p className="ad-muted ad-pad">Kayıt yok.</p>}
        </div>
      </section>
    </>
  );
}

/* ───────── ayarlar ───────── */
function SettingsView() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin", "settings"], queryFn: () => rpc<Settings>("admin_get_settings") });
  const [email, setEmail] = useState<string | null>(null);
  const [from, setFrom] = useState<string | null>(null);
  const [key, setKey] = useState("");
  const s = q.data;

  const save = useMutation({
    mutationFn: (p: Record<string, unknown>) => rpc<void>("admin_set_settings", { p }),
    onSuccess: () => {
      setKey("");
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      toast("Kaydedildi");
    },
    onError: (e) => toast(errorText(e), "error"),
  });
  const test = useMutation({
    mutationFn: () => rpc<void>("admin_test_email"),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin", "settings"] });
      // Gönderim birkaç saniye sürer; sonucu tekrar oku
      setTimeout(() => qc.invalidateQueries({ queryKey: ["admin", "settings"] }), 4000);
      setTimeout(() => qc.invalidateQueries({ queryKey: ["admin", "settings"] }), 9000);
    },
    onError: (e) => toast(errorText(e), "error"),
  });

  if (!s) return <Loading q={q} />;
  const ok = s.last_mail_status === "Gönderildi";
  return (
    <>
      <h1 className="ad-h1">Ayarlar</h1>
      <section className="ad-card ad-settings">
        <h2 className="ad-h2">Yeni kayıt e-postası</h2>
        <p className="ad-muted">Biri kaydolunca aşağıdaki adrese e-posta gelir. Gönderim için ücretsiz bir Resend hesabı kullanılır.</p>

        <label className="ad-switch">
          <input
            type="checkbox"
            checked={s.notify_signup}
            onChange={(e) => save.mutate({ notify_signup: e.target.checked })}
          />
          <span>Yeni kayıtta bana e-posta gönder</span>
        </label>

        <label className="ad-field">
          <span>Alıcı e-posta</span>
          <input
            className="ad-input"
            type="email"
            value={email ?? s.notify_email ?? ""}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        <label className="ad-field">
          <span>
            Resend API anahtarı{" "}
            {s.has_key ? <span className="ad-badge ad-badge--ok">kayıtlı: {s.key_hint}</span> : <span className="ad-badge ad-badge--warn">girilmedi</span>}
          </span>
          <input
            className="ad-input"
            type="password"
            autoComplete="off"
            data-1p-ignore
            placeholder={s.has_key ? "Değiştirmek için yeni anahtar yapıştır" : "re_…"}
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </label>

        <label className="ad-field">
          <span>Gönderen (isteğe bağlı)</span>
          <input
            className="ad-input"
            placeholder="musved <onboarding@resend.dev>"
            value={from ?? s.mail_from ?? ""}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>

        <div className="ad-row">
          <button
            className="ad-btn"
            disabled={save.isPending}
            onClick={() =>
              save.mutate({
                ...(email !== null ? { notify_email: email } : {}),
                ...(from !== null ? { mail_from: from } : {}),
                ...(key.trim() ? { resend_key: key.trim() } : {}),
              })
            }
          >
            Kaydet
          </button>
          <button className="ad-btn ad-btn--ghost" disabled={!s.has_key || test.isPending} onClick={() => test.mutate()}>
            Deneme e-postası gönder
          </button>
          {s.has_key && (
            <button className="ad-btn ad-btn--ghost ad-btn--danger" onClick={() => save.mutate({ resend_key: "" })}>
              Anahtarı sil
            </button>
          )}
        </div>
        {s.last_mail_status && (
          <p className={"ad-status" + (ok ? " is-ok" : "")}>
            Son gönderim: <b>{s.last_mail_status}</b> · {ago(s.last_mail_at)}
          </p>
        )}

        <details className="ad-help">
          <summary>Resend anahtarı nasıl alınır?</summary>
          <ol>
            <li>
              <b>resend.com</b> adresinde, bildirimin gelmesini istediğin e-postayla ücretsiz hesap aç.
            </li>
            <li>
              Sol menüden <b>API Keys</b> → <b>Create API Key</b> (izin: <i>Sending access</i>).
            </li>
            <li>
              <code>re_</code> ile başlayan anahtarı yukarıya yapıştır, <b>Kaydet</b>, sonra <b>Deneme e-postası gönder</b>.
            </li>
          </ol>
          <p className="ad-muted">
            Kendi alan adını Resend'e eklemediysen e-posta yalnız Resend hesabını açtığın adrese gönderilebilir; alıcı
            adresi o olmalı.
          </p>
        </details>
      </section>
    </>
  );
}
