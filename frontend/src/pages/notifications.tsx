import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { api, isAdmin } from '@/services/api';
import { useAccounts } from '@/hooks/use-api';
import { useSelectedAccount } from '@/hooks/use-selected-account';
import { cn, date, shortId, money } from '@/lib/utils';
import { AccountSelect } from '@/components/account-select';
import { Card } from '@/components/ui/card';
import { PageTitle, QueryState } from '@/components/shared';

const kinds: Record<string, { icon: LucideIcon; tone: string; title: string }> =
  {
    RECEIVE: {
      icon: ArrowDownLeft,
      tone: 'bg-primary/15 text-primary',
      title: 'Pix recebido',
    },
    TRANSFER: {
      icon: ArrowUpRight,
      tone: 'bg-muted text-foreground',
      title: 'Pix enviado',
    },
    CANCELED: {
      icon: Ban,
      tone: 'bg-muted text-muted-foreground',
      title: 'Pix cancelado',
    },
    FAILED: {
      icon: XCircle,
      tone: 'bg-destructive/15 text-destructive',
      title: 'Pix com falha',
    },
  };

export default function NotificationsPage() {
  const admin = isAdmin();
  const accounts = useAccounts();
  const [account, setAccount] = useSelectedAccount();
  const effectiveAccount = admin ? account : (accounts.data?.[0]?.id ?? '');
  const query = useQuery({
    queryKey: ['notifications', effectiveAccount],
    queryFn: () => api.notifications(effectiveAccount),
    enabled: admin || !!effectiveAccount,
  });
  const items = [...(query.data || [])].sort((a, b) =>
    b.notifiedAt.localeCompare(a.notifiedAt),
  );
  return (
    <>
      <PageTitle
        title="Notificações"
        description="Acompanhe os eventos das suas contas."
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          {admin && (
            <div className="w-full max-w-sm">
              <AccountSelect value={account} onChange={setAccount} all />
            </div>
          )}
          <span className="text-sm text-muted-foreground">
            {items.length} notificações
          </span>
        </div>
        <QueryState
          query={admin || effectiveAccount ? query : accounts}
          empty={!items.length}
          emptyTitle="Nenhuma notificação"
          emptyDescription="Os eventos de Pix das suas contas aparecerão aqui."
        >
          <ul className="divide-y divide-border">
            {items.map((n) => {
              const kind = kinds[n.type] ?? {
                icon: Bell,
                tone: 'bg-muted text-muted-foreground',
                title: 'Notificação',
              };
              const Icon = kind.icon;
              const sign =
                n.type === 'RECEIVE' ? '+' : n.type === 'TRANSFER' ? '−' : '';
              return (
                <li key={n.id} className="flex items-start gap-3 p-4">
                  <span
                    className={cn(
                      'grid size-10 shrink-0 place-items-center rounded-full',
                      kind.tone,
                    )}
                  >
                    <Icon size={20} aria-hidden />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-sm font-medium">{kind.title}</h3>
                    <p className="text-sm text-muted-foreground">{n.message}</p>
                    <p className="text-xs text-muted-foreground">
                      {n.description || 'Movimentação Pix'} · Conta{' '}
                      <span title={n.accountId}>{shortId(n.accountId)}</span> ·{' '}
                      <span title={n.transactionId}>
                        Transação {shortId(n.transactionId)}
                      </span>
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <strong
                      className={cn(
                        'block tabular-nums',
                        n.type === 'RECEIVE' && 'text-primary',
                      )}
                    >
                      {sign}
                      {money(n.amount)}
                    </strong>
                    <time
                      dateTime={n.notifiedAt}
                      className="text-xs text-muted-foreground"
                    >
                      {date(n.notifiedAt)}
                    </time>
                  </div>
                </li>
              );
            })}
          </ul>
        </QueryState>
      </Card>
    </>
  );
}
