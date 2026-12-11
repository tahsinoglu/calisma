import { Navigate } from "react-router-dom";
import { useBoards } from "../lib/queries";
import { useWsId } from "../lib/workspace";
import { useIsPhone } from "../lib/useIsPhone";

/** Ekipte son açılan tahta */
export const lastBoardInWsKey = (wsId: string) => `et.lastBoard.w.${wsId}`;

/**
 * Ana sayfa: telefonda Bugün ekranı; masaüstünde son açılan tahta,
 * hiç tahta yoksa Bugün ekranı (ilk kullanım adımlarıyla).
 */
export function HomePage() {
  const boards = useBoards();
  const ws = useWsId();
  const phone = useIsPhone();
  if (phone) return <Navigate to="/bugun" replace />;
  if (boards.isLoading) return null;
  const last = localStorage.getItem(lastBoardInWsKey(ws)) ?? localStorage.getItem("et.lastBoard");
  const list = (boards.data ?? []).filter((b) => !b.archived_at);
  const target = list.find((b) => b.id === last) ?? list[list.length - 1];
  if (target) return <Navigate to={`/t/${target.id}`} replace />;
  return <Navigate to="/bugun" replace />;
}
