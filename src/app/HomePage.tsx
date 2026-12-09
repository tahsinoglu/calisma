import { Navigate } from "react-router-dom";
import { useBoards } from "../lib/queries";
import { useWsId } from "../lib/workspace";
import { PageHeader } from "./PageHeader";

/** Ekipte son açılan tahta */
export const lastBoardInWsKey = (wsId: string) => `et.lastBoard.w.${wsId}`;

/** Ana sayfa: son açılan tahtaya git; yoksa kısa bir karşılama göster. */
export function HomePage() {
  const boards = useBoards();
  const ws = useWsId();
  if (boards.isLoading) return null;
  const last = localStorage.getItem(lastBoardInWsKey(ws)) ?? localStorage.getItem("et.lastBoard");
  const list = (boards.data ?? []).filter((b) => !b.archived_at);
  const target = list.find((b) => b.id === last) ?? list[list.length - 1];
  if (target) return <Navigate to={`/t/${target.id}`} replace />;
  return (
    <div className="et-page">
      <PageHeader title="Hoş geldiniz" />
      <div className="et-page__body et-empty">
        <p>Soldaki kenar çubuğundan bir proje oluşturun; ilk tahtası kendiliğinden açılır.</p>
        <p className="et-muted">
          Projedeki diğer tahtalar ekranın altında sekme olarak durur: + ile yenisini ekleyin, çift tıklayarak adını
          değiştirin.
        </p>
      </div>
    </div>
  );
}
