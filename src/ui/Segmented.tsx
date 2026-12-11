import { useLayoutEffect, useRef, useState } from "react";

/** Apple tarzı bölümlü seçici. Seçili beyaz kutu seçenekler arasında kayar. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ x: number; w: number } | null>(null);
  const [ready, setReady] = useState(false);

  useLayoutEffect(() => {
    const el = wrap.current?.querySelector<HTMLElement>(".et-seg__item.is-active");
    if (!el) return setThumb(null);
    const measure = () => setThumb({ x: el.offsetLeft, w: el.offsetWidth });
    measure();
    // ilk ölçümden sonra kaydırma animasyonunu aç (ilk açılışta kaymasın)
    const id = requestAnimationFrame(() => setReady(true));
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      cancelAnimationFrame(id);
      ro.disconnect();
    };
  }, [value, options.length]);

  return (
    <div className={"et-seg" + (thumb ? " has-thumb" : "")} role="radiogroup" aria-label={label} ref={wrap}>
      {thumb && (
        <span
          className={"et-seg__thumb" + (ready ? " is-ready" : "")}
          style={{ transform: `translateX(${thumb.x}px)`, width: thumb.w }}
          aria-hidden
        />
      )}
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          className={"et-seg__item" + (value === o.value ? " is-active" : "")}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
