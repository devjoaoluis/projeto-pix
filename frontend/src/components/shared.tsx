import { useId, useState, type ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Copy,
  Inbox,
  LoaderCircle,
  Search,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './ui/button';
import { Dialog } from './ui/dialog';
import { Badge, label } from './ui/badge';
import type { Transaction } from '@/types/api';
import { cn, money, shortId } from '@/lib/utils';
import { fieldClass } from './ui/input';
import { HIDDEN_MONEY } from '@/hooks/use-hide-amounts';
export function PageTitle({
  eyebrow = 'PROJETO PIX',
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="grid gap-1">
        <p className="text-xs font-semibold tracking-widest text-primary uppercase">
          {eyebrow}
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          {title}
        </h1>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>
      {action}
    </div>
  );
}
export function QueryState({
  query,
  empty,
  emptyTitle = 'Nenhum registro encontrado',
  emptyDescription = 'Os registros aparecerão aqui assim que estiverem disponíveis.',
  emptyAction,
  children,
}: {
  query: Pick<UseQueryResult, 'isPending' | 'isError' | 'error' | 'refetch'>;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  children: ReactNode;
}) {
  if (query.isPending)
    return (
      <div className="grid gap-3 p-4" aria-label="Carregando" role="status">
        {[1, 2, 3].map((i) => (
          <div key={i} className="h-10 animate-pulse rounded-md bg-muted" />
        ))}
      </div>
    );
  if (query.isError)
    return (
      <div
        className="flex flex-col items-center gap-2 px-6 py-10 text-center"
        role="alert"
      >
        <AlertCircle className="size-8 text-destructive" />
        <strong className="text-foreground">
          Não foi possível carregar os dados
        </strong>
        <p className="max-w-sm text-sm text-muted-foreground">
          {query.error?.message}
        </p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Tentar novamente
        </Button>
      </div>
    );
  if (empty)
    return (
      <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
        <div className="mb-1 rounded-full bg-muted p-3">
          <Inbox className="size-6 text-muted-foreground" />
        </div>
        <strong className="text-foreground">{emptyTitle}</strong>
        <p className="max-w-sm text-sm text-muted-foreground">
          {emptyDescription}
        </p>
        {emptyAction && <div className="mt-2">{emptyAction}</div>}
      </div>
    );
  return <>{children}</>;
}
export function Field({
  label: text,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: (id: string) => ReactNode;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {text}
      </label>
      {children(id)}
      {error && (
        <p className="text-xs text-destructive" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
export function SearchInput({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
}) {
  return (
    <div className="relative w-full max-w-sm">
      <Search
        size={16}
        className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
      />
      <input
        aria-label={placeholder}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(fieldClass, 'h-10 pl-9')}
      />
    </div>
  );
}
export function Submit({
  pending,
  children = 'Salvar',
}: {
  pending: boolean;
  children?: ReactNode;
}) {
  return (
    <Button type="submit" disabled={pending}>
      {pending && <LoaderCircle className="animate-spin" size={16} />}{' '}
      {pending ? 'Processando…' : children}
    </Button>
  );
}
export async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success('Copiado para a área de transferência.');
  } catch {
    toast.error(
      'Não foi possível copiar. Selecione e copie o texto manualmente.',
    );
  }
}
export function CopyButton({ value }: { value: string }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => void copy(value)}
      aria-label="Copiar"
    >
      <Copy size={15} />
    </Button>
  );
}
export function Confirm({
  title,
  description,
  onConfirm,
  trigger,
  danger = false,
}: {
  title: string;
  description: string;
  onConfirm: () => Promise<unknown>;
  trigger: ReactNode;
  danger?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <Dialog
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
        title={title}
        description={description}
      >
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => setOpen(false)}
          >
            Voltar
          </Button>
          <Button
            variant={danger ? 'destructive' : 'default'}
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                setOpen(false);
              } catch {
                /* mutation exposes error */
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? 'Processando…' : 'Confirmar'}
          </Button>
        </div>
      </Dialog>
    </>
  );
}
const TZ = 'America/Sao_Paulo';
const eventDate = (tx: Transaction) => tx.scheduledAt || tx.createdAt;
const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });
function dayTitle(key: string, d: Date) {
  const now = Date.now();
  if (key === dayKey(new Date(now))) return 'Hoje';
  if (key === dayKey(new Date(now - 86_400_000))) return 'Ontem';
  return d.toLocaleDateString('pt-BR', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}
export function TransactionTable({
  items,
  onCancel,
  onSelect,
  hideAmounts = false,
}: {
  items: Transaction[];
  onCancel?: (tx: Transaction) => void;
  onSelect?: (tx: Transaction) => void;
  hideAmounts?: boolean;
}) {
  const groups: { key: string; title: string; txs: Transaction[] }[] = [];
  [...items]
    .sort((a, b) => eventDate(b).localeCompare(eventDate(a)))
    .forEach((tx) => {
      const d = new Date(eventDate(tx));
      const key = dayKey(d);
      const last = groups[groups.length - 1];
      if (last?.key === key) last.txs.push(tx);
      else groups.push({ key, title: dayTitle(key, d), txs: [tx] });
    });
  return (
    <div className="grid gap-2">
      {groups.map((group) => (
        <section key={group.key}>
          <h3 className="px-4 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            {group.title}
          </h3>
          <ul>
            {group.txs.map((tx) => {
              const incoming = tx.type === 'RECEIVE';
              const name = tx.description || label(tx.type);
              return (
                <li
                  key={tx.id}
                  className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-3 last:border-0 hover:bg-muted/60"
                >
                  <span
                    className={cn(
                      'flex size-10 shrink-0 items-center justify-center rounded-full',
                      incoming
                        ? 'bg-primary/15 text-primary'
                        : 'bg-muted text-muted-foreground',
                    )}
                  >
                    {incoming ? (
                      <ArrowDownLeft size={18} aria-hidden />
                    ) : (
                      <ArrowUpRight size={18} aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1 basis-40">
                    {onSelect ? (
                      <button
                        className="block max-w-full min-h-6 truncate text-left text-sm font-medium text-foreground hover:underline"
                        onClick={() => onSelect(tx)}
                      >
                        {name}
                      </button>
                    ) : (
                      <p className="truncate text-sm font-medium text-foreground">
                        {name}
                      </p>
                    )}
                    <p
                      className="truncate text-xs text-muted-foreground"
                      title={tx.id}
                    >
                      {label(tx.type)} · {shortId(tx.id)} ·{' '}
                      {new Date(eventDate(tx)).toLocaleTimeString('pt-BR', {
                        timeZone: TZ,
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                  <div className="ml-auto flex items-center gap-3">
                    <span
                      className={cn(
                        'text-sm font-semibold tabular-nums',
                        incoming ? 'text-primary' : 'text-foreground',
                      )}
                    >
                      {incoming ? '+' : '−'}{' '}
                      {hideAmounts ? HIDDEN_MONEY : money(tx.amount)}
                    </span>
                    <Badge value={tx.status} />
                    {onCancel &&
                      !['CANCELED', 'FAILED'].includes(tx.status) && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onCancel(tx)}
                        >
                          Cancelar
                        </Button>
                      )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
export function Detail({ data }: { data: Record<string, ReactNode> }) {
  return (
    <dl className="grid divide-y divide-border rounded-lg border border-border bg-muted/40 text-sm">
      {Object.entries(data).map(([k, v]) => (
        <div
          key={k}
          className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5"
        >
          <dt className="text-muted-foreground">{k}</dt>
          <dd className="font-medium break-all text-foreground">{v ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}
