import { useCallback, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { Check, ChevronDown, ListChecks } from 'lucide-react';
import { api, isAdmin } from '@/services/api';
import { useAccounts, useUsers } from '@/hooks/use-api';
import { cn } from '@/lib/utils';

const OPEN_KEY = 'pix:demo-checklist-open';
const MANUAL_KEY = 'pix:demo-checklist-manual';
const DAY = 24 * 60 * 60 * 1000;
// Contas criadas pelo seed (admin, Maria, Lucas); Carlos nasce sem conta.
const SEED_ACCOUNTS = 3;
const SEED_KEY = 'maria@exemplo.com';

function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* sem armazenamento: vale só nesta sessão */
  }
}

const recent = (iso: string) => Date.now() - new Date(iso).getTime() < DAY;

export function DemoChecklist({ onNavigate }: { onNavigate?: () => void }) {
  const [open, setOpen] = useState(() => load(OPEN_KEY, false));
  const [manual, setManual] = useState<Record<string, boolean>>(() =>
    load(MANUAL_KEY, {}),
  );
  const admin = isAdmin();
  const accounts = useAccounts();
  const users = useUsers(admin);
  const firstAccountId = accounts.data?.[0]?.id ?? '';
  const transactions = useQuery({
    queryKey: ['transactions', admin ? 'all' : firstAccountId],
    queryFn: () =>
      admin ? api.transactions() : api.transactions(firstAccountId),
    enabled: admin || !!firstAccountId,
  });
  // Uma requisição por conta e por usuário: só com o painel aberto e sem refazer a cada foco,
  // senão o painel inteiro esbarra no rate limit da API (120 req/min por IP).
  const fanOut = {
    enabled: open,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  } as const;
  const keys = useQueries({
    queries: (accounts.data ?? []).map((a) => ({
      queryKey: ['keys', a.id],
      queryFn: () => api.keys(a.id),
      ...fanOut,
    })),
  });
  const reports = useQueries({
    queries: (users.data ?? []).map((u) => ({
      queryKey: ['reports', u.id],
      queryFn: () => api.reports(u.id),
      ...fanOut,
    })),
  });

  const txs = transactions.data ?? [];
  const steps = [
    {
      id: 'conta',
      title: 'Criar conta',
      to: '/contas',
      derived: (accounts.data?.length ?? 0) > SEED_ACCOUNTS,
    },
    {
      id: 'chave',
      title: 'Cadastrar chave Pix',
      to: '/chaves',
      // shortcut: sem como separar chaves do seed das criadas; usa a chave do seed e as últimas 24 h.
      derived: keys.some((q) =>
        q.data?.some((k) => k.key !== SEED_KEY && recent(k.createdAt)),
      ),
    },
    {
      id: 'pix',
      title: 'Enviar Pix',
      to: '/transferencias',
      derived: txs.some(
        (t) =>
          t.type === 'TRANSFER' &&
          t.status === 'COMPLETED' &&
          recent(t.createdAt),
      ),
    },
    {
      id: 'cobranca',
      title: 'Cobrança paga',
      to: '/cobrancas',
      derived: txs.some((t) => t.status === 'PAID'),
    },
    {
      // Notificação existir não prova que foi vista: só marcação manual.
      id: 'notificacoes',
      title: 'Ver notificações',
      to: '/notificacoes',
      derived: false,
    },
    {
      id: 'relatorio',
      title: 'Gerar relatório',
      to: '/relatorios',
      derived: reports.some((q) => !!q.data?.length),
    },
    {
      id: 'fraude',
      title: 'Bloqueio por fraude',
      to: '/demonstracao',
      derived: !!accounts.data?.some(
        (a) => a.blockedReason === 'SUSPECTED_FRAUD',
      ),
    },
  ];
  const doneCount = steps.filter((s) => s.derived || manual[s.id]).length;

  const toggleOpen = () => {
    setOpen(!open);
    save(OPEN_KEY, !open);
  };
  const toggleManual = useCallback(
    (id: string) =>
      setManual((m) => {
        const next = { ...m, [id]: !m[id] };
        save(MANUAL_KEY, next);
        return next;
      }),
    [],
  );
  const clear = () => {
    setManual({});
    save(MANUAL_KEY, {});
  };

  return (
    <section
      aria-label="Roteiro da demo"
      className="border-t border-sidebar-border px-3 py-2"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="demo-checklist"
        onClick={toggleOpen}
        className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-foreground"
      >
        <ListChecks className="size-5" aria-hidden />
        <span className="flex-1 text-left">Roteiro da demo</span>
        <span className="text-xs text-muted-foreground tabular-nums">
          {doneCount}/{steps.length}
        </span>
        <ChevronDown
          className={cn('size-4 transition-transform', open && 'rotate-180')}
          aria-hidden
        />
      </button>
      {open && (
        <div id="demo-checklist" className="mt-1 max-h-64 overflow-y-auto">
          <ul className="grid gap-0.5">
            {steps.map((s) => {
              const done = s.derived || !!manual[s.id];
              return (
                <li key={s.id} className="flex items-center gap-2 px-3">
                  <input
                    type="checkbox"
                    checked={done}
                    disabled={s.derived}
                    onChange={() => toggleManual(s.id)}
                    aria-label={`${s.title}${s.derived ? ' (concluído automaticamente)' : ''}`}
                    className="size-4 shrink-0 accent-primary"
                  />
                  <Link
                    to={s.to}
                    onClick={onNavigate}
                    className={cn(
                      'flex min-h-8 flex-1 items-center gap-1 text-sm hover:underline',
                      done
                        ? 'text-muted-foreground line-through'
                        : 'text-foreground',
                    )}
                  >
                    {s.title}
                    {s.derived && (
                      <Check className="size-3.5 text-primary" aria-hidden />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            onClick={clear}
            className="mt-1 min-h-8 px-3 text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground"
          >
            Limpar marcações
          </button>
        </div>
      )}
    </section>
  );
}
