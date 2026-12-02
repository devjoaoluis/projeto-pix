import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  Circle,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { api, ApiError } from '@/services/api';
import { useAccounts, useUsers } from '@/hooks/use-api';
import { saveLastFraud } from '@/lib/fraud';
import { money, shortId, uuid } from '@/lib/utils';
import type { FraudEvaluation } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { FraudBlockedDialog } from '@/components/fraud/fraud-blocked-dialog';
import { CopyButton, PageTitle, QueryState } from '@/components/shared';

const LUCAS_EMAIL = 'lucas.fraude@exemplo.com';
const MARIA_EMAIL = 'maria@exemplo.com';
const RESET_COMMAND = 'docker compose down -v && docker compose up -d --build';

type Step = {
  label: string;
  status: 'pending' | 'running' | 'ok' | 'error';
  amount?: number;
  score?: number;
  detail?: string;
  error?: string;
};

const initialSteps = (): Step[] => [
  ...[1, 2, 3, 4].map((n) => ({
    label: `Transferência ${n} de 5 para ${MARIA_EMAIL}`,
    status: 'pending' as const,
    amount: 1,
  })),
  { label: 'Criar chave Pix nova na conta da Maria', status: 'pending' },
  {
    label: 'Transferência 5 de 5 para a chave nova',
    status: 'pending',
    amount: 10,
  },
];

const messageOf = (e: unknown) =>
  e instanceof ApiError ? e.message : 'Falha inesperada.';

function StepIcon({ status }: { status: Step['status'] }) {
  if (status === 'running')
    return <Loader2 className="size-5 animate-spin text-primary" aria-hidden />;
  if (status === 'ok')
    return <CheckCircle2 className="size-5 text-primary" aria-hidden />;
  if (status === 'error')
    return <XCircle className="size-5 text-destructive" aria-hidden />;
  return <Circle className="size-5 text-muted-foreground" aria-hidden />;
}

const statusText = {
  pending: 'Aguardando',
  running: 'Em andamento',
  ok: 'Concluído',
  error: 'Erro',
};

export default function DemoPage() {
  const users = useUsers();
  const accounts = useAccounts();
  const client = useQueryClient();
  const [steps, setSteps] = useState<Step[]>([]);
  const [running, setRunning] = useState(false);
  const [blocked, setBlocked] = useState<FraudEvaluation>();

  const lucas = users.data?.find((u) => u.email === LUCAS_EMAIL);
  const maria = users.data?.find((u) => u.email === MARIA_EMAIL);
  const lucasAccount = accounts.data?.find((a) => a.userId === lucas?.id);
  const mariaAccount = accounts.data?.find((a) => a.userId === maria?.id);
  const ready = !!(lucasAccount && mariaAccount);
  const lucasBlocked = lucasAccount && lucasAccount.status !== 'ACTIVE';

  function patch(i: number, change: Partial<Step>) {
    setSteps((prev) => prev.map((s, j) => (j === i ? { ...s, ...change } : s)));
  }

  async function run() {
    if (!lucasAccount || !mariaAccount) return;
    setRunning(true);
    setBlocked(undefined);
    setSteps(initialSteps());
    let target = MARIA_EMAIL;
    let last: FraudEvaluation | null = null;
    try {
      for (let i = 0; i < 6; i++) {
        patch(i, { status: 'running' });
        try {
          if (i === 4) {
            const key = await api.createKey(mariaAccount.id);
            target = key.key;
            patch(i, { status: 'ok', detail: `Chave ${key.key}` });
            continue;
          }
          const result = await api.transfer(lucasAccount.id, {
            pixKey: target,
            amount: i === 5 ? 10 : 1,
            description: 'Cena de fraude',
            idempotencyKey: uuid(),
          });
          last = result.fraudEvaluation ?? null;
          if (last) saveLastFraud(lucasAccount.id, last);
          patch(i, {
            status: 'ok',
            score: last?.score ?? 0,
            detail: last?.blocked ? 'Conta bloqueada por fraude' : undefined,
          });
        } catch (e) {
          patch(i, { status: 'error', error: messageOf(e) });
          return;
        }
      }
      if (last?.blocked) setBlocked(last);
    } finally {
      setRunning(false);
      await client.invalidateQueries();
    }
  }

  return (
    <>
      <PageTitle
        title="Cena de fraude"
        description="Veja o bloqueio por suspeita de fraude acontecer com a API real."
      />
      <QueryState
        query={users.isError ? users : accounts}
        empty={users.isSuccess && accounts.isSuccess && !ready}
        emptyTitle="Dados de demonstração não encontrados"
        emptyDescription={`Não achamos os usuários ${LUCAS_EMAIL} e ${MARIA_EMAIL} com conta. O seed de demonstração não rodou: suba o ambiente com ${RESET_COMMAND}.`}
      >
        {lucasAccount && mariaAccount && (
          <div className="grid gap-6">
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ['Origem', lucas?.name, lucasAccount],
                ['Destinatária', maria?.name, mariaAccount],
              ].map(([role, name, acc]) => {
                const a = acc as typeof lucasAccount;
                return (
                  <Card key={a.id} className="grid gap-1 p-4">
                    <p className="text-sm text-muted-foreground">
                      {role as string}
                    </p>
                    <p className="font-medium text-foreground">
                      {name as string}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Conta {shortId(a.id)}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <strong className="tabular-nums">
                        {money(a.balance)}
                      </strong>
                      <Badge value={a.status} />
                    </div>
                  </Card>
                );
              })}
            </div>
            <Card className="grid gap-3 p-5">
              <h2 className="font-semibold">Como funciona</h2>
              <p className="text-sm text-muted-foreground">
                Cada transferência passa por 9 regras; 70 pontos ou mais
                bloqueiam a conta.
              </p>
              <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
                <li>5 envios em 30 minutos: +30</li>
                <li>Valor 10 vezes a média da conta: +20</li>
                <li>Chave Pix recém-criada: +20</li>
              </ul>
              <p className="text-sm text-muted-foreground">
                Total esperado: 70 pontos, exatamente o limite de bloqueio.
              </p>
              {lucasBlocked ? (
                <div
                  role="status"
                  className="grid gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-4 text-sm"
                >
                  <p className="flex items-center gap-2 font-medium text-destructive">
                    <ShieldAlert size={16} aria-hidden /> A conta do Lucas já
                    está bloqueada
                  </p>
                  <p className="text-muted-foreground">
                    Conta bloqueada por fraude não pode ser reativada. Para
                    repetir a cena, recrie o ambiente:
                  </p>
                  <div className="flex items-center gap-1">
                    <code className="min-w-0 rounded bg-muted px-2 py-1 text-xs break-all">
                      {RESET_COMMAND}
                    </code>
                    <CopyButton value={RESET_COMMAND} />
                  </div>
                </div>
              ) : (
                <div>
                  <Button onClick={() => void run()} disabled={running}>
                    <ShieldAlert size={16} aria-hidden />
                    {running ? 'Simulando…' : 'Simular movimentação suspeita'}
                  </Button>
                </div>
              )}
            </Card>
            {steps.length > 0 && (
              <Card className="p-5">
                <h2 className="mb-3 font-semibold">Linha do tempo</h2>
                <ol className="grid gap-3" aria-live="polite">
                  {steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <StepIcon status={s.status} />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-foreground">
                          {s.label}
                          <span className="sr-only">
                            {' '}
                            — {statusText[s.status]}
                          </span>
                        </p>
                        {s.detail && (
                          <p className="text-xs break-all text-muted-foreground">
                            {s.detail}
                          </p>
                        )}
                        {s.error && (
                          <p role="alert" className="text-xs text-destructive">
                            {s.error}
                          </p>
                        )}
                      </div>
                      <div className="text-right tabular-nums">
                        {s.amount !== undefined && <p>{money(s.amount)}</p>}
                        {s.score !== undefined && (
                          <p className="text-xs text-muted-foreground">
                            score {s.score}
                          </p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </div>
        )}
      </QueryState>
      <FraudBlockedDialog
        evaluation={blocked}
        accountId={lucasAccount?.id}
        onClose={() => setBlocked(undefined)}
      />
    </>
  );
}
