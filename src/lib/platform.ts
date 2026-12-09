/** Apple cihazında mıyız (Cmd tuşu)? Diğerlerinde Ctrl. */
export const isApple =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent);

/** Kısayol gösterimi: "⌘K" veya "Ctrl+K" */
export const shortcutLabel = (key: string) => (isApple ? `⌘${key}` : `Ctrl+${key}`);

/** Olayda Cmd (Mac) / Ctrl (diğer) basılı mı? */
export const isModKey = (e: KeyboardEvent | React.KeyboardEvent) =>
  isApple ? e.metaKey : e.ctrlKey;
