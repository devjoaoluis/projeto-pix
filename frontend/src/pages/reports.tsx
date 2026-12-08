import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FilePlus2, FileText } from 'lucide-react';
import { api, getUserId, isAdmin } from '@/services/api';
import { useAction, useLookup, useUsers } from '@/hooks/use-api';
import type { Report } from '@/types/api';
import { cn, date, money, shortId } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Input, Select } from '@/components/ui/input';
import {
  Table,
  TableCell,
  TableHead,
  TableRow,
  amountClass,
} from '@/components/ui/table';
import {
  CopyButton,
  Detail,
  Field,
  PageTitle,
  QueryState,
  Submit,
} from '@/components/shared';

function Kpi({
  title,
  value,
  tone,
}: {
  title: string;
  value: string;
  tone?: 'in' | 'out';
}) {
  return (
    <div className="rounded-lg border border-border bg-background p-3">
      <p className="text-xs text-muted-foreground">{title}</p>
      <p
        className={cn(
          'text-lg font-semibold tabular-nums',
          tone === 'in' && 'text-primary',
        )}
      >
        {value}
      </p>
    </div>
  );
}

export default function ReportsPage() {
  const admin = isAdmin();
  const users = useUsers(admin);
  const [user, setUser] = useState('');
  const effectiveUser = admin ? user : (getUserId() ?? '');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [mode, setMode] = useState('USER');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Report>();
  const [error, setError] = useState('');
  const [id, setId] = useState('');
  const query = useQuery({
    queryKey: ['reports', effectiveUser],
    queryFn: () => api.reports(effectiveUser),
    enabled: !!effectiveUser,
  });
  const create = useAction(
    async () => {
      const result = await api.createReport(
        effectiveUser,
        mode === 'PERIOD' ? { startDate: start, endDate: end } : undefined,
      );
      return result.report;
    },
    (report) => {
      setOpen(false);
      setSelected(report);
    },
  );
  const lookup = useLookup(async (id: string) =>
    setSelected(await api.report(id.trim())),
  );
  const balance = selected
    ? Number(selected.totalReceived) - Number(selected.totalSent)
    : 0;
  return (
    <>
      <PageTitle
        title="Relatórios"
        description="Consulte os resultados e o histórico da sua operação."
        action={
          <Button
            disabled={!effectiveUser}
            aria-describedby="report-hint"
            onClick={() => {
              setError('');
              setOpen(true);
            }}
          >
            <FilePlus2 size={17} /> Gerar relatório
          </Button>
        }
      />
      <div className={admin ? 'mb-4 grid gap-4 md:grid-cols-2' : 'mb-4 grid gap-4'}>
        {admin && (
          <Card className="grid gap-2 p-4">
            <h2 className="text-sm font-semibold">Relatórios de um usuário</h2>
            <div className="flex flex-wrap items-center gap-3">
              <Select
                aria-label="Usuário do relatório"
                className="max-w-sm flex-1"
                value={user}
                onChange={(e) => setUser(e.target.value)}
              >
                <option value="">Selecione um usuário</option>
                {users.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </Select>
            </div>
            <p id="report-hint" className="text-xs text-muted-foreground">
              {user
                ? 'Use “Gerar relatório” para criar um novo relatório deste usuário.'
                : 'Selecione um usuário para listar o histórico e habilitar “Gerar relatório”.'}
            </p>
          </Card>
        )}
        <Card className="grid gap-2 p-4">
          <h2 className="text-sm font-semibold">Consultar por ID</h2>
          <form
            className="flex flex-wrap items-center gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              lookup.mutate(id);
            }}
          >
            <Input
              aria-label="ID do relatório"
              placeholder="Consultar pelo ID"
              required
              className="max-w-sm flex-1"
              value={id}
              onChange={(e) => setId(e.target.value)}
            />
            <Button variant="outline" type="submit" disabled={lookup.isPending}>
              Consultar
            </Button>
          </form>
          <p className="text-xs text-muted-foreground">
            Cole o ID de um relatório já gerado para abrir seus totais.
          </p>
        </Card>
      </div>
      <Card>
        {admin && (
          <QueryState query={users}>
            <span />
          </QueryState>
        )}
        {effectiveUser ? (
          <QueryState
            query={query}
            empty={!query.data?.length}
            emptyTitle="Nenhum relatório para este usuário"
            emptyDescription="Gere um relatório geral ou por período para ver os totais aqui."
            emptyAction={
              <Button
                onClick={() => {
                  setError('');
                  setOpen(true);
                }}
              >
                <FilePlus2 size={17} /> Gerar relatório
              </Button>
            }
          >
            <Table>
              <thead>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Tipo</TableHead>
                  <TableHead>Gerado em</TableHead>
                  <TableHead className="text-right">Transações</TableHead>
                  <TableHead className="text-right">Total enviado</TableHead>
                  <TableHead className="text-right">Total recebido</TableHead>
                  <TableHead>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </thead>
              <tbody>
                {query.data?.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>
                      <Badge value={r.type} />
                    </TableCell>
                    <TableCell>{date(r.createdAt)}</TableCell>
                    <TableCell className={amountClass}>
                      {r.totalTransactions}
                    </TableCell>
                    <TableCell className={amountClass}>
                      −{money(r.totalSent)}
                    </TableCell>
                    <TableCell className={cn(amountClass, 'text-primary')}>
                      +{money(r.totalReceived)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => lookup.mutate(r.id)}
                      >
                        Ver relatório
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </QueryState>
        ) : (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <div className="mb-1 rounded-full bg-muted p-3">
              <FileText className="size-6 text-muted-foreground" />
            </div>
            <strong className="text-foreground">Escolha um usuário</strong>
            <p className="max-w-sm text-sm text-muted-foreground">
              Consulte relatórios gerais ou gere um relatório por período.
            </p>
          </div>
        )}
      </Card>
      <Dialog open={open} onOpenChange={setOpen} title="Gerar relatório">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (mode === 'PERIOD' && (!start || !end || start > end)) {
              setError('Informe um período válido.');
              return;
            }
            setError('');
            create.mutate();
          }}
        >
          <Field label="Tipo de relatório">
            {(id) => (
              <Select
                id={id}
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="USER">Geral do usuário</option>
                <option value="PERIOD">Por período</option>
              </Select>
            )}
          </Field>
          {mode === 'PERIOD' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Data inicial">
                {(id) => (
                  <Input
                    type="date"
                    id={id}
                    required
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                )}
              </Field>
              <Field label="Data final">
                {(id) => (
                  <Input
                    type="date"
                    id={id}
                    required
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                )}
              </Field>
            </div>
          )}
          {(error || create.isError) && (
            <p role="alert" className="text-sm text-destructive">
              {error || create.error?.message}
            </p>
          )}
          <Submit pending={create.isPending}>Gerar relatório</Submit>
        </form>
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={() => setSelected(undefined)}
        title="Detalhes do relatório"
        description="Totais calculados pela API. Os critérios de inclusão são definidos pelo backend."
      >
        {selected && (
          <>
            <div className="grid gap-2 sm:grid-cols-3">
              <Kpi
                title="Entradas"
                value={`+${money(selected.totalReceived)}`}
                tone="in"
              />
              <Kpi
                title="Saídas"
                value={`−${money(selected.totalSent)}`}
                tone="out"
              />
              <Kpi
                title="Saldo do período"
                value={`${balance < 0 ? '−' : balance > 0 ? '+' : ''}${money(Math.abs(balance))}`}
                tone={balance > 0 ? 'in' : undefined}
              />
            </div>
            <Detail
              data={{
                ID: (
                  <span className="inline-flex items-center gap-1">
                    <span title={selected.id}>{shortId(selected.id)}</span>
                    <CopyButton value={selected.id} />
                  </span>
                ),
                Tipo: <Badge value={selected.type} />,
                Transações: selected.totalTransactions,
                Início: date(selected.startDate),
                Fim: date(selected.endDate),
                'Gerado em': date(selected.createdAt),
              }}
            />
          </>
        )}
      </Dialog>
    </>
  );
}
