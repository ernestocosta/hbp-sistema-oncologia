import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider, useAuth } from '@/contexts/AuthContext';
import { AppLayout } from '@/components/AppLayout';
import { Toaster } from '@/components/ui/toaster';
import { LoginPage } from '@/pages/LoginPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { PacientesPage } from '@/pages/PacientesPage';
import { PacienteDetailPage } from '@/pages/PacienteDetailPage';
import { AgendaPage } from '@/pages/AgendaPage';
import { FarmaciaPage } from '@/pages/FarmaciaPage';
import { RelatoriosPage } from '@/pages/RelatoriosPage';
import { UsuariosPage } from '@/pages/UsuariosPage';
import { AuditoriaPage } from '@/pages/AuditoriaPage';
import { PendingAccessPage } from '@/pages/PendingAccessPage';
import { SolicitacoesAcessoPage } from '@/pages/SolicitacoesAcessoPage';
import { CadastrosPage } from '@/pages/CadastrosPage';
import { ExtravasamentoPage } from '@/pages/ExtravasamentoPage';
import { ReacaoInfusionalPage } from '@/pages/ReacaoInfusionalPage';
import { DerramamentoPage } from '@/pages/DerramamentoPage';
import { MonitoramentoPacientePage } from '@/pages/MonitoramentoPacientePage';
import { MonitoramentoOralPage } from '@/pages/MonitoramentoOralPage';
import { OutrasEspecialidadesPage } from '@/pages/OutrasEspecialidadesPage';
import { PesquisaClinicaPage } from '@/pages/PesquisaClinicaPage';
import { EproPage } from '@/pages/EproPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function AdminOnly({ children }: { children: React.ReactNode }) {
  const { hasRole } = useAuth();
  return hasRole('admin') ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

/** Monitoramento ePRO: coordenação (admin) e enfermagem (editor). */
function EproOnly({ children }: { children: React.ReactNode }) {
  const { hasRole } = useAuth();
  return hasRole('admin') || hasRole('editor') ? <>{children}</> : <Navigate to="/dashboard" replace />;
}

function PendingGuard() {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!loading && !user) navigate('/login', { replace: true });
    else if (!loading && user && !user.pending) navigate('/dashboard', { replace: true });
  }, [user, loading, navigate]);
  if (loading || !user) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }
  return <PendingAccessPage />;
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/aguardando-acesso" element={<PendingGuard />} />
            <Route element={<AppLayout />}>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/pacientes" element={<PacientesPage />} />
              <Route path="/pacientes/:id" element={<PacienteDetailPage />} />
              <Route path="/agenda" element={<AgendaPage />} />
              <Route path="/farmacia" element={<FarmaciaPage />} />
              <Route path="/relatorios" element={<RelatoriosPage />} />
              <Route path="/extravasamento" element={<ExtravasamentoPage />} />
              <Route path="/reacao-infusional" element={<ReacaoInfusionalPage />} />
              <Route path="/derramamento" element={<DerramamentoPage />} />
              <Route path="/monitoramento-paciente" element={<MonitoramentoPacientePage />} />
              <Route path="/monitoramento-oral" element={<MonitoramentoOralPage />} />
              <Route path="/monitoramento-epro" element={<EproOnly><EproPage /></EproOnly>} />
              <Route path="/outras-especialidades" element={<OutrasEspecialidadesPage />} />
              <Route path="/pesquisa-clinica" element={<PesquisaClinicaPage />} />
              <Route path="/cadastros" element={<AdminOnly><CadastrosPage /></AdminOnly>} />
              <Route path="/solicitacoes" element={<AdminOnly><SolicitacoesAcessoPage /></AdminOnly>} />
              <Route path="/usuarios" element={<AdminOnly><UsuariosPage /></AdminOnly>} />
              <Route path="/auditoria" element={<AdminOnly><AuditoriaPage /></AdminOnly>} />
            </Route>
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          <Toaster />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}
