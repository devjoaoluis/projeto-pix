import { useCallback, useEffect, useState } from 'react';
import { Route, Routes, Link, Navigate, useLocation } from 'react-router-dom';
import { useQueryClient, useIsFetching } from '@tanstack/react-query';
import { Bell, Menu, RefreshCw } from 'lucide-react';
import Dashboard from '@/pages/dashboard';
import HomePage from '@/pages/home';
import DemoPage from '@/pages/demo';
import UsersPage from '@/pages/users';
import AccountsPage from '@/pages/accounts';
import KeysPage from '@/pages/keys';
import TransfersPage from '@/pages/transfers';
import ChargesPage from '@/pages/charges';
import NotificationsPage from '@/pages/notifications';
import ReportsPage from '@/pages/reports';
import LoginPage from '@/pages/login';
import RegisterPage from '@/pages/register';
import ProfilePage from '@/pages/profile';
import { AUTH_EVENT, clearToken, getToken, isAdmin } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Sidebar, getVisibleNavigation } from '@/components/layout/sidebar';
import { NotFound } from '@/components/layout/not-found';

export default function App() {
  const [menu, setMenu] = useState(false);
  const location = useLocation();
  const client = useQueryClient();
  const fetching = useIsFetching();
  const [authed, setAuthed] = useState(() => !!getToken());
  useEffect(() => {
    const onLogout = () => setAuthed(false);
    window.addEventListener(AUTH_EVENT, onLogout);
    return () => window.removeEventListener(AUTH_EVENT, onLogout);
  }, []);
  const closeMenu = useCallback((open: boolean) => setMenu(open), []);
  const logout = () => {
    clearToken();
    client.clear();
    setAuthed(false);
  };
  if (!authed) {
    return (
      <Routes>
        <Route
          path="/cadastro"
          element={<RegisterPage onRegister={() => setAuthed(true)} />}
        />
        <Route
          path="*"
          element={<LoginPage onLogin={() => setAuthed(true)} />}
        />
      </Routes>
    );
  }
  const admin = isAdmin();
  const title =
    getVisibleNavigation(admin).find((n) => n.path === location.pathname)
      ?.title ??
    (location.pathname === '/perfil' ? 'Meu perfil' : 'Página não encontrada');
  return (
    <div className="min-h-screen">
      <a href="#content" className="skip-link">
        Ir para o conteúdo
      </a>
      <Sidebar
        open={menu}
        isAdmin={admin}
        onOpenChange={closeMenu}
        onLogout={logout}
      />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b border-border bg-background/90 px-4 backdrop-blur lg:px-8">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMenu(true)}
              aria-label="Abrir navegação"
            >
              <Menu />
            </Button>
            <span className="text-sm font-semibold">{title}</span>
          </div>
          <div className="flex items-center gap-1">
            <span className="mr-2 hidden items-center gap-2 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground sm:inline-flex">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />
              Simulação
            </span>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => void client.invalidateQueries()}
              aria-label="Atualizar dados"
            >
              <RefreshCw className={fetching ? 'animate-spin' : ''} />
            </Button>
            <Button variant="ghost" size="icon" asChild>
              <Link to="/notificacoes" aria-label="Ver notificações">
                <Bell />
              </Link>
            </Button>
          </div>
        </header>
        <main
          id="content"
          tabIndex={-1}
          className="mx-auto w-full max-w-6xl px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-10"
        >
          <Routes>
            <Route path="/" element={admin ? <Dashboard /> : <HomePage />} />
            <Route
              path="/usuarios"
              element={admin ? <UsersPage /> : <Navigate to="/" replace />}
            />
            <Route path="/contas" element={<AccountsPage />} />
            <Route path="/chaves" element={<KeysPage />} />
            <Route path="/transferencias" element={<TransfersPage />} />
            <Route path="/cobrancas" element={<ChargesPage />} />
            <Route path="/notificacoes" element={<NotificationsPage />} />
            <Route path="/relatorios" element={<ReportsPage />} />
            <Route
              path="/demonstracao"
              element={admin ? <DemoPage /> : <Navigate to="/" replace />}
            />
            <Route path="/perfil" element={<ProfilePage />} />
            <Route
              path="/cadastro"
              element={<Navigate to="/" replace />}
            />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
