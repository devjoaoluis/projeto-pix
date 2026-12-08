import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  Home,
  LayoutDashboard,
  Users,
  Landmark,
  KeyRound,
  ArrowLeftRight,
  QrCode,
  Bell,
  FileChartColumn,
  Zap,
  ShieldAlert,
  LogOut,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn, initials } from '@/lib/utils';
import { DemoChecklist } from '@/components/demo/demo-checklist';
import { useCurrentUser } from '@/hooks/use-api';
import { getTokenPayload } from '@/services/api';

export interface NavItem {
  path: string;
  title: string;
  icon: LucideIcon;
  adminOnly?: boolean;
  userOnly?: boolean;
}

export const navigation: NavItem[] = [
  { path: '/', title: 'Visão geral', icon: LayoutDashboard, adminOnly: true },
  { path: '/', title: 'Início', icon: Home, userOnly: true },
  { path: '/usuarios', title: 'Usuários', icon: Users, adminOnly: true },
  { path: '/contas', title: 'Contas bancárias', icon: Landmark },
  { path: '/chaves', title: 'Chaves Pix', icon: KeyRound },
  { path: '/transferencias', title: 'Transferências', icon: ArrowLeftRight },
  { path: '/cobrancas', title: 'Cobranças', icon: QrCode },
  { path: '/notificacoes', title: 'Notificações', icon: Bell },
  { path: '/relatorios', title: 'Relatórios', icon: FileChartColumn },
  { path: '/demonstracao', title: 'Demonstração', icon: ShieldAlert, adminOnly: true },
];

export function getVisibleNavigation(admin: boolean) {
  return navigation.filter(
    (item) => (!item.adminOnly || admin) && (!item.userOnly || !admin),
  );
}

const DESKTOP = '(min-width: 1024px)';

// Sem matchMedia (jsdom) assume desktop.
function useIsDesktop() {
  const [desktop, setDesktop] = useState(
    () => !window.matchMedia || window.matchMedia(DESKTOP).matches,
  );
  useEffect(() => {
    if (!window.matchMedia) return;
    const mq = window.matchMedia(DESKTOP);
    const on = () => setDesktop(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return desktop;
}

function SidebarContent({
  isAdmin,
  onNavigate,
  onLogout,
}: {
  isAdmin: boolean;
  onNavigate?: () => void;
  onLogout: () => void;
}) {
  const items = getVisibleNavigation(isAdmin);
  const currentUser = useCurrentUser();
  const payload = getTokenPayload();
  const displayName = currentUser.data?.name || payload?.email || 'Usuário';
  const subtitle = currentUser.data?.name
    ? currentUser.data.email || (isAdmin ? 'Administrador' : 'Conta pessoal')
    : isAdmin
      ? 'Administrador'
      : 'Conta pessoal';
  return (
    <>
      <Link
        to="/"
        onClick={onNavigate}
        className="flex items-center gap-3 px-5 py-5 text-foreground"
      >
        <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Zap className="size-5" aria-hidden />
        </span>
        <span className="text-base font-semibold">projeto-pix</span>
      </Link>
      <nav
        aria-label="Navegação principal"
        className="flex flex-1 flex-col gap-1 overflow-y-auto px-3"
      >
        {items.map((n) => (
          <NavLink
            key={n.path}
            to={n.path}
            end={n.path === '/'}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'relative flex min-h-10 items-center gap-3 rounded-md px-3 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-sidebar-accent text-foreground before:absolute before:inset-y-2 before:left-0 before:w-1 before:rounded-full before:bg-primary'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                <n.icon
                  className={cn('size-5', isActive && 'text-primary')}
                  aria-hidden
                />
                {n.title}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {isAdmin && <DemoChecklist onNavigate={onNavigate} />}
      <div className="flex items-center justify-between gap-2 border-t border-sidebar-border p-4">
        <Link
          to="/perfil"
          onClick={onNavigate}
          title={`${displayName} (${subtitle})`}
          className="-m-1 flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-1 transition-colors hover:bg-sidebar-accent/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span
            aria-hidden
            className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary"
          >
            {initials(displayName)}
          </span>
          <div className="min-w-0">
            <strong className="block truncate text-sm text-foreground">
              {displayName}
            </strong>
            <span className="block truncate text-xs text-muted-foreground">
              {subtitle}
            </span>
          </div>
        </Link>
        <Button
          variant="ghost"
          size="sm"
          onClick={onLogout}
          className="shrink-0"
        >
          <LogOut aria-hidden /> Sair
        </Button>
      </div>
    </>
  );
}

export function Sidebar({
  open,
  isAdmin,
  onOpenChange,
  onLogout,
}: {
  open: boolean;
  isAdmin: boolean;
  onOpenChange: (open: boolean) => void;
  onLogout: () => void;
}) {
  const desktop = useIsDesktop();
  const { pathname } = useLocation();
  // Fecha a gaveta ao navegar.
  useEffect(() => onOpenChange(false), [pathname, onOpenChange]);

  if (desktop)
    return (
      <aside className="fixed inset-y-0 left-0 z-30 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
        <SidebarContent isAdmin={isAdmin} onLogout={onLogout} />
      </aside>
    );

  // Radix Dialog já fecha no ESC e no clique fora.
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-black/60" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-sidebar text-sidebar-foreground shadow-xl outline-none"
        >
          <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
          <SidebarContent
            isAdmin={isAdmin}
            onNavigate={() => onOpenChange(false)}
            onLogout={onLogout}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
