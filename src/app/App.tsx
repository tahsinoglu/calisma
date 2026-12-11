import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "../lib/auth";
import { useMyWorkspaces, WorkspaceProvider } from "../lib/workspace";
import { NoWorkspacePage } from "../features/workspace/NoWorkspacePage";
import { LoginPage } from "../features/auth/LoginPage";
import { SetPasswordPage } from "../features/auth/SetPasswordPage";
import { BoardPage } from "../features/boards/BoardPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { TasksPage } from "../features/tasks/TasksPage";
import { TodayPage } from "../features/today/TodayPage";
import { ProjectsPage } from "../features/projects/ProjectsPage";
import { Toaster } from "../ui/toast";
import { HomePage } from "./HomePage";
import { Layout } from "./Layout";
import { Splash } from "./Splash";
import { LandingPage } from "../features/landing/LandingPage";
import { lazy, Suspense } from "react";

// Gizli yönetici paneli: ayrı parça olarak yüklenir, sitede bağlantısı yok
const AdminPage = lazy(() => import("../features/admin/AdminPage").then((m) => ({ default: m.AdminPage })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true },
  },
});

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
        <Toaster />
        <div className="et-statusbar-fill" aria-hidden />
      </AuthProvider>
    </QueryClientProvider>
  );
}

/** Giriş yapılmamışsa giriş ekranı; ekibi yoksa ekip kurma ekranı; değilse uygulama. */
function Gate() {
  const { loading, session, profile, mustSetPassword } = useAuth();
  // Profil ve ekip listesi aynı anda istenir (açılışı hızlandırır)
  const workspaces = useMyWorkspaces(session?.user.id);
  if (loading || (session && workspaces.isLoading)) return <Splash />;
  if (!session) return <PublicRoutes />;
  if (!profile) return <LoginPage />;
  if (mustSetPassword) return <SetPasswordPage />;
  const list = workspaces.data ?? [];
  if (!list.length) return <NoWorkspacePage onCreated={() => workspaces.refetch()} />;
  return (
    <WorkspaceProvider list={list} refresh={workspaces.refetch}>
      <AppRoutes />
    </WorkspaceProvider>
  );
}

/** Giriş yapmamış ziyaretçi: "/" tanıtım sayfası, "/giris" giriş; diğer adresler (ör. paylaşılan
 *  tahta bağlantısı) doğrudan giriş ekranını açar, girişten sonra aynı adrese devam edilir. */
function PublicRoutes() {
  return (
    <Routes>
      <Route index element={<LandingPage />} />
      <Route path="*" element={<LoginPage />} />
    </Routes>
  );
}

function AppRoutes() {
  return (
    <Routes>
      <Route
        path="yonetim/*"
        element={
          <Suspense fallback={<Splash />}>
            <AdminPage />
          </Suspense>
        }
      />
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="t/:boardId" element={<BoardPage />} />
        <Route path="bugun" element={<TodayPage />} />
        <Route path="gorevler" element={<TasksPage />} />
        <Route path="tahtalar" element={<ProjectsPage />} />
        <Route path="ayarlar" element={<SettingsPage />} />
        <Route path="giris" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
