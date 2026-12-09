import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "../lib/auth";
import { LoginPage } from "../features/auth/LoginPage";
import { BoardPage } from "../features/boards/BoardPage";
import { SettingsPage } from "../features/settings/SettingsPage";
import { TasksPage } from "../features/tasks/TasksPage";
import { Toaster } from "../ui/toast";
import { HomePage } from "./HomePage";
import { Layout } from "./Layout";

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
      </AuthProvider>
    </QueryClientProvider>
  );
}

/** Giriş yapılmamışsa veya ekipte değilse giriş ekranı; değilse uygulama. */
function Gate() {
  const { loading, session, member } = useAuth();
  if (loading) return <div className="et-splash" />;
  if (!session || !member) return <LoginPage />;
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="t/:boardId" element={<BoardPage />} />
        <Route path="gorevler" element={<TasksPage />} />
        <Route path="ayarlar" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
