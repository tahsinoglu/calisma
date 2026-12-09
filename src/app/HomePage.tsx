import { Navigate } from "react-router-dom";
import { useBoards } from "../lib/queries";
import { PageHeader } from "./PageHeader";

export const LAST_BOARD_KEY = "et.lastBoard";

/** Ana sayfa: son açılan tahtaya git; yoksa kısa bir karşılama göster. */
export function HomePage() {
  const boards = useBoards();
  if (boards.isLoading) return null;
  const last = localStorage.getItem(LAST_BOARD_KEY);
  const list = (boards.data ?? []).filter((b) => !b.archived_at);
  const target = list.find((b) => b.id === last) ?? list[list.length - 1];
  if (target) return <Navigate to={`/t/${target.id}`} replace />;
  return (
    <div className="et-page">
      <PageHeader title="Hoş geldiniz" />
      <div className="et-page__body et-empty">
        <p>Soldaki kenar çubuğundan bir proje oluşturun, sonra içine tahta ekleyin.</p>
        <p className="et-muted">
          Örneğin “Fersah” projesi → “Giriş ekranı”, “Oyun ekranı”, “Hatalar” tahtaları.
        </p>
      </div>
    </div>
  );
}
