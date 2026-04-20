import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import Sidebar from "@/components/Sidebar";
import CalendarPage from "@/pages/CalendarPage";
import DashboardPage from "@/pages/DashboardPage";
import VslPage from "@/pages/VslPage";
import AdsPage from "@/pages/AdsPage";
import QualidadePage from "@/pages/QualidadePage";
import ValidacoesPage from "@/pages/ValidacoesPage";
import FechamentoPage from "@/pages/FechamentoPage";
import PerformancePage from "@/pages/PerformancePage";
import RoiPage from "@/pages/RoiPage";
import ImportarPage from "@/pages/ImportarPage";
import ConfiguracoesPage from "@/pages/ConfiguracoesPage";
import NotFound from "@/pages/NotFound";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 1, staleTime: 30_000 } },
});

function AppLayout() {
  return (
    <div className="flex h-screen bg-background">
      <Sidebar />
      <main className="flex-1 overflow-hidden flex flex-col">
        <Routes>
          <Route path="/" element={<CalendarPage />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/vsl" element={<VslPage />} />
          <Route path="/ads" element={<AdsPage />} />
          <Route path="/qualidade" element={<QualidadePage />} />
          <Route path="/validacoes" element={<ValidacoesPage />} />
          <Route path="/fechamento" element={<FechamentoPage />} />
          <Route path="/performance" element={<PerformancePage />} />
          <Route path="/roi" element={<RoiPage />} />
          <Route path="/importar" element={<ImportarPage />} />
          <Route path="/configuracoes" element={<ConfiguracoesPage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
    </div>
  );
}

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <Toaster />
      <Sonner richColors position="top-right" />
      <BrowserRouter>
        <AppLayout />
      </BrowserRouter>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
