import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Wallet,
  Users,
  Landmark,
  Activity,
  Send,
  KeyRound,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAccounts, useUsers } from '@/hooks/use-api';
import { HIDDEN_MONEY, useHideAmounts } from '@/hooks/use-hide-amounts';
import { money, date } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { HideAmountsButton } from '@/components/money/hide-amounts-button';
import { PageTitle, QueryState, TransactionTable } from '@/components/shared';
export default function Dashboard() {
  const accounts = useAccounts();
  const users = useUsers();
  const { hidden, toggle } = useHideAmounts();
  const transactions = useQuery({
    queryKey: ['transactions'],
    queryFn: () => api.transactions(),
  });
  const notifications = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.notifications(),
  });
  const total = accounts.data?.reduce((sum, a) => sum + Number(a.balance), 0);
  const metrics = [
    {
      name: 'Contas ativas',
      value: accounts.data?.filter((a) => a.status === 'ACTIVE').length,
      query: accounts,
      icon: Landmark,
    },
    {
      name: 'Usuários cadastrados',
      value: users.data?.length,
      query: users,
      icon: Users,
    },
    {
      name: 'Transações registradas',
      value: transactions.data?.length,
      query: transactions,
      icon: Activity,
    },
  ];
  return (
    <>
      <PageTitle
        title="Visão geral"
        description="Suas contas e movimentações em um só lugar."
        action={
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link to="/transferencias">
                <Send /> Enviar Pix
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/cobrancas">
                <QrCode /> Cobrar
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/chaves">
                <KeyRound /> Chaves
              </Link>
            </Button>
            <Button asChild variant="ghost">
              <Link to="/demonstracao">
                <ShieldAlert /> Cena de fraude
              </Link>
            </Button>
          </div>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card className="bg-linear-to-br from-primary/20 to-card p-6">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Wallet size={18} /> Saldo consolidado
            </span>
            <HideAmountsButton hidden={hidden} onToggle={toggle} />
          </div>
          <QueryState query={accounts}>
            <p className="mt-2 text-4xl font-semibold tracking-tight text-foreground tabular-nums">
              {hidden ? HIDDEN_MONEY : money(total || 0)}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {accounts.data?.length || 0} contas no total
            </p>
          </QueryState>
        </Card>
        <div className="grid gap-4 sm:grid-cols-3">
          {metrics.map((stat) => (
            <Card className="p-4" key={stat.name}>
              <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-primary">
                <stat.icon size={18} aria-hidden />
              </span>
              <p className="mt-3 text-sm text-muted-foreground">{stat.name}</p>
              <QueryState query={stat.query}>
                <p className="text-2xl font-semibold text-foreground tabular-nums">
                  {stat.value ?? 0}
                </p>
              </QueryState>
            </Card>
          ))}
        </div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
        <Card>
          <div className="flex items-center justify-between gap-2 p-4 pb-0">
            <h2 className="text-base font-semibold text-foreground">
              Movimentações recentes
            </h2>
            <Link
              className="inline-flex min-h-10 items-center gap-1 text-sm text-primary hover:underline"
              to="/transferencias"
            >
              Ver todas <ArrowRight size={15} />
            </Link>
          </div>
          <QueryState
            query={transactions}
            empty={!transactions.data?.length}
            emptyTitle="Nenhuma movimentação ainda"
            emptyDescription="Envie seu primeiro Pix para ver o extrato aqui."
          >
            <TransactionTable
              hideAmounts={hidden}
              items={[...(transactions.data || [])]
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
                .slice(0, 5)}
            />
          </QueryState>
        </Card>
        <Card>
          <div className="flex items-center justify-between gap-2 p-4 pb-0">
            <h2 className="text-base font-semibold text-foreground">
              Notificações
            </h2>
            {notifications.isPending ? (
              <span
                className="h-6 w-8 animate-pulse rounded-full bg-muted"
                role="status"
                aria-label="Carregando"
              />
            ) : (
              <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-foreground tabular-nums">
                {notifications.data?.length ?? 0}
              </span>
            )}
          </div>
          <QueryState
            query={notifications}
            empty={!notifications.data?.length}
            emptyTitle="Sem notificações"
            emptyDescription="Avisos sobre suas transações aparecem aqui."
          >
            <ul className="grid gap-1 p-2">
              {[...(notifications.data || [])]
                .reverse()
                .slice(0, 4)
                .map((n) => (
                  <li key={n.id} className="flex gap-3 rounded-md p-2">
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />
                    <div className="min-w-0">
                      <p className="text-sm text-foreground">{n.message}</p>
                      <p className="text-xs text-muted-foreground">
                        {date(n.notifiedAt)}
                      </p>
                    </div>
                  </li>
                ))}
            </ul>
          </QueryState>
          <Link
            className="inline-flex min-h-10 items-center gap-1 px-4 pb-3 text-sm text-primary hover:underline"
            to="/notificacoes"
          >
            Todas as notificações <ArrowRight size={15} />
          </Link>
        </Card>
      </div>
    </>
  );
}
