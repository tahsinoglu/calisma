import { Excalidraw } from "@excalidraw/excalidraw";
import { useSystemTheme } from "../lib/useSystemTheme";

export function App() {
  const theme = useSystemTheme();
  return (
    <div className="board-canvas">
      <Excalidraw langCode="tr-TR" theme={theme} aiEnabled={false} />
    </div>
  );
}
