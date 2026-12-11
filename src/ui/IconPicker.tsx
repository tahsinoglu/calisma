import { isLightColor } from "./EntityIcon";
import { useState } from "react";
import { Dialog } from "./Dialog";

const EMOJIS = [
  "📁", "🚀", "🎯", "💡", "📣", "🎨", "🖥️", "📱",
  "🛒", "📈", "💰", "🧾", "📦", "🏠", "🏢", "🏗️",
  "📚", "✏️", "📝", "🗓️", "🤝", "👥", "❤️", "⭐",
  "🔥", "🌱", "☕", "🎬", "📷", "🎵", "⚽", "✈️",
  "🧪", "🔧", "⚙️", "🛡️", "🌍", "🍀", "🐝", "🦄",
];
export const ICON_COLORS = ["#5b5bd5", "#007aff", "#30a46c", "#ff9500", "#e5484d", "#d6409f", "#8e4ec6", "#12a594", "#6e6e73", "#ffffff"];

/**
 * Simge seçici: emoji (ya da kendin yaz) + renk. "Varsayılan" seçimi temizler.
 * `letter` verilirse (ekip) önizlemede emoji yokken baş harf görünür.
 */
export function IconPicker({
  title,
  initialIcon,
  initialColor,
  letter,
  onSave,
  onClose,
}: {
  title: string;
  initialIcon: string | null | undefined;
  initialColor: string | null | undefined;
  letter?: string;
  onSave: (v: { icon: string | null; color: string | null }) => void;
  onClose: () => void;
}) {
  const [icon, setIcon] = useState<string | null>(initialIcon ?? null);
  const [color, setColor] = useState<string | null>(initialColor ?? null);
  const [custom, setCustom] = useState("");

  return (
    <Dialog title={title} onClose={onClose} width={400}>
      <div className="et-iconpicker">
        <div className="et-iconpicker__head">
          <span
            className={"et-iconpicker__preview" + (letter !== undefined ? " is-square" : "") + (isLightColor(color) ? " is-light" : "")}
            style={color ? (letter !== undefined ? { background: color } : { color }) : undefined}
          >
            {icon || (letter !== undefined ? letter : "📁")}
          </span>
        </div>
        <p className="et-filter__label">Simge</p>
        <div className="et-iconpicker__grid">
          <button
            type="button"
            className={"et-iconpicker__cell is-none" + (!icon ? " is-active" : "")}
            onClick={() => setIcon(null)}
            title="Simge yok"
          >
            {letter !== undefined ? letter : "–"}
          </button>
          {EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              className={"et-iconpicker__cell" + (icon === e ? " is-active" : "")}
              onClick={() => setIcon(e)}
            >
              {e}
            </button>
          ))}
        </div>
        <label className="et-iconpicker__custom">
          <span className="et-muted">Başka bir emoji:</span>
          <input
            className="et-input et-input--sm"
            value={custom}
            maxLength={8}
            placeholder="ör. 🦊"
            onChange={(e) => {
              setCustom(e.target.value);
              const v = e.target.value.trim();
              if (v) setIcon(v);
            }}
          />
        </label>
        <p className="et-filter__label">Renk</p>
        <div className="et-iconpicker__colors">
          <button
            type="button"
            className={"et-iconpicker__swatch is-default" + (!color ? " is-active" : "")}
            onClick={() => setColor(null)}
            aria-label="Varsayılan renk"
            title="Varsayılan"
          />
          {ICON_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              className={"et-iconpicker__swatch" + (color === c ? " is-active" : "") + (c === "#ffffff" ? " is-white" : "")}
              style={{ background: c }}
              onClick={() => setColor(c)}
              aria-label={"Renk " + c}
            />
          ))}
        </div>
        <div className="et-dialog__actions">
          <button className="et-btn" onClick={onClose}>
            Vazgeç
          </button>
          <button className="et-btn et-btn--primary" onClick={() => onSave({ icon, color })}>
            Kaydet
          </button>
        </div>
      </div>
    </Dialog>
  );
}
