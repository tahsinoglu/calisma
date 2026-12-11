-- Proje ve ekip simgesi: emoji (isteğe bağlı) + renk (isteğe bağlı). Boşsa varsayılan görünür.
alter table public.projects add column if not exists icon text;
alter table public.projects add column if not exists color text;
alter table public.workspaces add column if not exists icon text;
alter table public.workspaces add column if not exists color text;

alter table public.projects drop constraint if exists projects_icon_len;
alter table public.projects add constraint projects_icon_len check (icon is null or char_length(icon) between 1 and 16);
alter table public.projects drop constraint if exists projects_color_hex;
alter table public.projects add constraint projects_color_hex check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
alter table public.workspaces drop constraint if exists workspaces_icon_len;
alter table public.workspaces add constraint workspaces_icon_len check (icon is null or char_length(icon) between 1 and 16);
alter table public.workspaces drop constraint if exists workspaces_color_hex;
alter table public.workspaces add constraint workspaces_color_hex check (color is null or color ~ '^#[0-9a-fA-F]{6}$');
-- Yetki: mevcut kurallar geçerli (proje: projeye erişen herkes; ekip: yalnız yönetici).
