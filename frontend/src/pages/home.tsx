import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  KeyRound,
  Landmark,
  QrCode,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAccounts, useCurrentUser } from '@/hooks/use-api';
import { HIDDEN_MONEY, useHideAmounts } from '@/hooks/use-hide-amounts';
import { date, money, shortId } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { HideAmountsButton } from '@/components/money/hide-amounts-button';
import { PageTitle, QueryState, TransactionTable } from '@/components/shared';

export default function HomePage() {
  const currentUser = useCurrentUser();
  const accounts = useAccounts();
  const { hidden, toggle } = useHideAmounts();
  const account = accounts.data?.[0];
  const accountId = account?.id ?? '';

  const keys = useQuery({
    queryKey: ['keys', accountId],
    queryFn: () => api.keys(accountId),
    enabled: !!accountId,
  });
  const transactions = useQuery({
    queryKey: ['transactions', accountId],
    queryFn: () => api.transactions(accountId),
    enabled: !!accountId,
  });
  const notifications = useQuery({
    queryKey: ['notifications', accountId],
    queryFn: () => api.notifications(accountId),
    enabled: !!accountId,
  });

  const activeKeys = keys.data?.filter((k) => k.status === 'ACTIVE').length ?? 0;

  return (
    <>
      <PageTitle
        eyebrow={currentUser.data ? `Olá, ${currentUser.data.name}` : undefined}
        title="Início"
        description="Acompanhe seu saldo disponível e suas movimentações."
        action={
          account && (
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
            </div>
          )
        }
      />
      <QueryState
        query={accounts}
        empty={!account}
        emptyTitle="Você ainda não tem uma conta bancária"
        emptyDescription="Crie sua conta bancária para visualizar seu saldo disponível e realizar transferências Pix."
        emptyAction={
          <Button asChild>
            <Link to="/contas">Criar minha conta</Link>
          </Button>
        }
      >
        {account && (
          <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
              <Card className="bg-linear-to-br from-primary/20 to-card p-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <Wallet size={18} aria-hidden /> Saldo disponível
                  </span>
                  <HideAmountsButton hidden={hidden} onToggle={toggle} />
                </div>
                <p className="mt-2 text-4xl font-semibold tracking-tight text-foreground tabular-nums">
                  {hidden ? HIDDEN_MONEY : money(account.balance)}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  <Badge value={account.status} />
                  <span>Conta {shortId(account.id)}</span>
                </div>
              </Card>
              <div className="grid gap-4 sm:grid-cols-3">
                <Card className="p-4">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <ShieldCheck size={18} aria-hidden />
                  </span>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Limite diário
                  </p>
                  <p className="text-xl font-semibold text-foreground tabular-nums">
                    {account.dailyLimit === null
                      ? 'Sem limite'
                      : hidden
                        ? HIDDEN_MONEY
                        : money(account.dailyLimit)}
                  </p>
                </Card>
                <Card className="p-4">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <KeyRound size={18} aria-hidden />
                  </span>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Chaves ativas
                  </p>
                  <QueryState query={keys}>
                    <p className="text-2xl font-semibold text-foreground tabular-nums">
                      {activeKeys}
                    </p>
                  </QueryState>
                </Card>
                <Card className="p-4">
                  <span className="flex size-10 items-center justify-center rounded-full bg-primary/15 text-primary">
                    <Landmark size={18} aria-hidden />
                  </span>
                  <p className="mt-3 text-sm text-muted-foreground">
                    Minha conta
                  </p>
                  <Link
                    to="/contas"
                    className="mt-1 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
                  >
                    Gerenciar <ArrowRight size={15} />
                  </Link>
                </Card>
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
                            <p className="text-sm text-foreground">
                              {n.message}
                            </p>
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
        )}
      </QueryState>
    </>
  );
}
