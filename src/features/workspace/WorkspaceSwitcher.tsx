import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { errorText, supabase } from "../../lib/supabase";
import { useWorkspace } from "../../lib/workspace";
import { PromptDialog } from "../../ui/Dialog";
import { Menu, type MenuItem } from "../../ui/Menu";
import { toast } from "../../ui/toast";
import { PlusIcon, checkIcon, chevronDownIcon, settingsIcon, usersIcon } from "../../ui/icons";

/** Kenar çubuğunun üstünde: seçili ekip, tıklayınca ekip değiştir / yeni ekip. */
export function WorkspaceSwitcher() {
  const { list, current, select, refresh } = useWorkspace();
  const navigate = useNavigate();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const [creating, setCreating] = useState(false);

  const switchTo = (id: string) => {
    select(id);
    navigate("/");
  };

  const create = async (name: string) => {
    const { data, error } = await supabase.rpc("create_workspace", { p_name: name });
    if (error) return toast(errorText(error), "error");
    await refresh();
    switchTo(data as string);
    toast(`"${name}" ekibi oluşturuldu`);
  };

  const items: MenuItem[] = [
    ...list.map((w) => ({
      label: w.name,
      icon: w.id === current.id ? checkIcon : usersIcon,
      onSelect: () => switchTo(w.id),
    })),
    { label: "Yeni ekip oluştur…", icon: PlusIcon, onSelect: () => setCreating(true) },
    { label: "Ekip ayarları ve üyeler", icon: settingsIcon, onSelect: () => navigate("/ayarlar#ekip") },
  ];

  return (
    <>
      <button
        className="et-ws-switcher"
        title="Ekip değiştir"
        aria-haspopup="menu"
        onClick={(e) => setAnchor(anchor ? null : e.currentTarget)}
      >
        <span className="et-ws-switcher__avatar" aria-hidden>
          {current.name.slice(0, 1).toLocaleUpperCase("tr")}
        </span>
        <span className="et-ws-switcher__name">{current.name}</span>
        <span className="et-ws-switcher__chevron">{chevronDownIcon}</span>
      </button>
      {anchor && <Menu anchor={anchor} items={items} onClose={() => setAnchor(null)} />}
      {creating && (
        <PromptDialog
          title="Yeni ekip"
          label="Ekip adı"
          confirmLabel="Oluştur"
          onClose={() => setCreating(false)}
          onSubmit={create}
        />
      )}
    </>
  );
}
