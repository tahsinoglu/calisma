// Görev bitince kısa kutlama: konfeti parçacıkları + hafif titreşim.
// Hareket azaltma tercihi açıksa yalnızca küçük bir onay halkası.

const COLORS = ["#5b5bd5", "#8b7cf6", "#ff6b9a", "#ffb84d", "#4cc38a", "#4dabf7"];

export function celebrate(x = window.innerWidth / 2, y = window.innerHeight / 2, big = false) {
  try {
    navigator.vibrate?.(big ? [12, 40, 18] : 12);
  } catch {
    /* desteklenmiyor */
  }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const layer = document.createElement("div");
  layer.className = "et-confetti";
  layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  if (reduce) {
    const ring = document.createElement("span");
    ring.className = "et-confetti__ring";
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    layer.appendChild(ring);
  } else {
    const n = big ? 80 : 26;
    for (let i = 0; i < n; i++) {
      const p = document.createElement("span");
      p.className = "et-confetti__p";
      const angle = big ? Math.random() * Math.PI * 2 : -Math.PI / 2 + (Math.random() - 0.5) * 2.2;
      const dist = (big ? 160 : 70) + Math.random() * (big ? 260 : 90);
      p.style.left = `${x}px`;
      p.style.top = `${y}px`;
      p.style.background = COLORS[i % COLORS.length];
      p.style.setProperty("--dx", `${Math.cos(angle) * dist}px`);
      p.style.setProperty("--dy", `${Math.sin(angle) * dist}px`);
      p.style.setProperty("--r", `${(Math.random() - 0.5) * 720}deg`);
      p.style.animationDelay = `${Math.random() * 60}ms`;
      if (i % 3 === 0) p.style.borderRadius = "50%";
      layer.appendChild(p);
    }
  }
  window.setTimeout(() => layer.remove(), 1400);
}

/** Olayın konumundan kutla (tıklanan onay kutusunun ortası) */
export function celebrateFrom(e: { currentTarget: EventTarget | null }, big = false) {
  const el = e.currentTarget as HTMLElement | null;
  const r = el?.getBoundingClientRect();
  celebrate(r ? r.left + r.width / 2 : undefined, r ? r.top + r.height / 2 : undefined, big);
}
