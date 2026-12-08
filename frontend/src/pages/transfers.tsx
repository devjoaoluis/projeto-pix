import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CheckCircle2,
  QrCode,
  Send,
  SlidersHorizontal,
  TriangleAlert,
} from 'lucide-react';
import { api, isAdmin } from '@/services/api';
import { useAccounts, useAction } from '@/hooks/use-api';
import {
  transferSchema,
  amountNumber,
  isValidDailyLimit,
} from '@/lib/validation';
import { looksLikePixBrCode, parsePixBrCode } from '@/lib/pix-brcode';
import { cn, date, money, shortId } from '@/lib/utils';
import type { FraudEvaluation, Transaction } from '@/types/api';
import { saveLastFraud } from '@/lib/fraud';
import { useSelectedAccount } from '@/hooks/use-selected-account';
import { FraudBlockedDialog } from '@/components/fraud/fraud-blocked-dialog';
import { RiskMeter } from '@/components/fraud/risk-meter';
import { RuleList } from '@/components/fraud/rule-list';
import { buildTransferDraft, type TransferDraft } from '@/lib/transfer-draft';
import { AccountSelect } from '@/components/account-select';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  CopyButton,
  Detail,
  Field,
  PageTitle,
  QueryState,
  Submit,
  TransactionTable,
} from '@/components/shared';
type Draft = TransferDraft;
function formatParty(
  name?: string | null,
  cpfMasked?: string | null,
  accountId?: string | null,
) {
  if (!name && !accountId) return null;
  if (!name) return accountId;
  return (
    <div className="text-right">
      <div>{name}</div>
      {cpfMasked && (
        <div className="text-xs font-normal text-muted-foreground tabular-nums">
          CPF {cpfMasked}
        </div>
      )}
    </div>
  );
}
export default function TransfersPage() {
  const [account, setAccount] = useSelectedAccount();
  const [params, setParams] = useSearchParams();
  const [blocked, setBlocked] = useState<FraudEvaluation>();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [tab, setTab] = useState('all');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>();
  const previousDraft = useRef<Draft | undefined>(undefined);
  const autoFillRef = useRef<{
    rawCode: string;
    amount: string;
    description: string;
  } | null>(null);
  const [cancel, setCancel] = useState<Transaction>();
  const [selected, setSelected] = useState<Transaction>();
  const [limitOpen, setLimitOpen] = useState(false);
  const [limitAccount, setLimitAccount] = useState('');
  const [limitValue, setLimitValue] = useState('');
  const [limitError, setLimitError] = useState('');
  const [receipt, setReceipt] = useState<{
    tx: Transaction;
    pixKey: string;
    fraud?: FraudEvaluation | null;
  }>();
  const admin = isAdmin();
  const accounts = useAccounts();
  const effectiveAccount = admin ? account : (accounts.data?.[0]?.id ?? '');
  const validDates = !start || !end || start <= end;
  const query = useQuery({
    queryKey: ['transactions', effectiveAccount, start, end],
    queryFn: () => api.transactions(effectiveAccount, start, end),
    enabled: validDates && (admin || !!effectiveAccount),
  });
  const form = useForm({
    resolver: zodResolver(transferSchema),
    defaultValues: {
      account: '',
      pixKey: '',
      amount: '',
      description: '',
      scheduledAt: '',
    },
  });
  const send = useAction(
    async (v: Draft) => {
      const { account, scheduledAt, ...body } = v;
      const result = scheduledAt
        ? await api.schedule(account, { ...body, scheduledAt })
        : await api.transfer(account, body);
      // Agendamento devolve só a transação; envio imediato traz a avaliação de fraude.
      const fraud = 'fraudEvaluation' in result ? result.fraudEvaluation : null;
      if (fraud) saveLastFraud(account, fraud);
      return {
        tx: 'transaction' in result ? result.transaction : result,
        pixKey: v.pixKey,
        fraud,
      };
    },
    (done) => {
      setDraft(undefined);
      setOpen(false);
      if (done.fraud?.blocked) setBlocked(done.fraud);
      else setReceipt(done);
      previousDraft.current = undefined;
      autoFillRef.current = null;
      form.reset({
        account: !admin ? effectiveAccount : '',
        pixKey: '',
        amount: '',
        description: '',
        scheduledAt: '',
      });
    },
  );
  useEffect(() => {
    if (!admin && effectiveAccount && !form.getValues('account')) {
      form.setValue('account', effectiveAccount);
    }
  }, [admin, effectiveAccount, form]);
  function openForm() {
    if (!form.getValues('account') && effectiveAccount)
      form.setValue('account', effectiveAccount);
    setOpen(true);
  }
  // Link /transferencias?novo=1&chave=...&conta=...: abre o form preenchido e limpa a URL.
  useEffect(() => {
    if (params.get('novo') !== '1') return;
    const chave = params.get('chave');
    const conta = params.get('conta');
    if (chave) form.setValue('pixKey', chave);
    if (admin && conta) {
      form.setValue('account', conta);
      setAccount(conta);
    } else if (effectiveAccount) {
      form.setValue('account', effectiveAccount);
    }
    setOpen(true);
    setParams({}, { replace: true });
  }, [params, setParams, form, admin, effectiveAccount, setAccount]);
  const pixKeyValue = form.watch('pixKey');
  const parsedCharge = parsePixBrCode(pixKeyValue);
  const invalidBrCode = !parsedCharge && looksLikePixBrCode(pixKeyValue);
  const matchedChargeAccount = parsedCharge
    ? accounts.data?.find((a) => a.id === parsedCharge.pixKey)
    : undefined;
  const chargeDestinationLabel = parsedCharge
    ? parsedCharge.merchantName ||
      (matchedChargeAccount
        ? `Conta ${shortId(matchedChargeAccount.id)}`
        : parsedCharge.pixKey)
    : '';
  useEffect(() => {
    if (parsedCharge) {
      if (autoFillRef.current?.rawCode === parsedCharge.rawCode) return;
      const nextAmount = parsedCharge.amount
        ? parsedCharge.amount.replace('.', ',')
        : '';
      const nextDescription = parsedCharge.description ?? '';
      if (nextAmount) {
        form.setValue('amount', nextAmount, { shouldValidate: true });
      }
      if (
        nextDescription &&
        (!form.getValues('description') ||
          form.getValues('description') === autoFillRef.current?.description)
      ) {
        form.setValue('description', nextDescription, { shouldValidate: true });
      }
      autoFillRef.current = {
        rawCode: parsedCharge.rawCode,
        amount: nextAmount,
        description: nextDescription,
      };
      return;
    }
    if (autoFillRef.current) {
      if (
        autoFillRef.current.amount &&
        form.getValues('amount') === autoFillRef.current.amount
      ) {
        form.setValue('amount', '');
      }
      if (
        autoFillRef.current.description &&
        form.getValues('description') === autoFillRef.current.description
      ) {
        form.setValue('description', '');
      }
      autoFillRef.current = null;
    }
  }, [parsedCharge, form]);
  const cancelAction = useAction(
    (id: string) => api.cancel(id),
    () => setCancel(undefined),
  );
  const limitAction = useAction(
    ({ accountId, dailyLimit }: { accountId: string; dailyLimit: number }) =>
      api.accountAction(accountId, 'daily-limit', { dailyLimit }),
    () => setLimitOpen(false),
  );
  function openLimit() {
    const targetId = effectiveAccount;
    const currentAcc = accounts.data?.find((a) => a.id === targetId);
    setLimitAccount(targetId);
    setLimitValue(
      currentAcc?.dailyLimit ? currentAcc.dailyLimit.replace('.', ',') : '',
    );
    setLimitError('');
    setLimitOpen(true);
  }
  const currentLimitAcc = accounts.data?.find((a) => a.id === limitAccount);
  const items = (query.data || []).filter(
    (t) => tab !== 'scheduled' || t.status === 'SCHEDULED',
  );
  return (
    <>
      <PageTitle
        title="Transferências"
        description="Envie Pix e acompanhe cada movimentação."
        action={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={!admin && !effectiveAccount}
              onClick={openLimit}
            >
              <SlidersHorizontal size={16} aria-hidden /> Ajustar limite
            </Button>
            <Button
              disabled={!admin && !effectiveAccount}
              onClick={openForm}
            >
              <Send size={16} aria-hidden /> Enviar Pix
            </Button>
          </div>
        }
      />
      <Card>
        <div
          className={
            admin
              ? 'grid gap-3 p-4 sm:grid-cols-[minmax(0,2fr)_1fr_1fr]'
              : 'grid gap-3 p-4 sm:grid-cols-2'
          }
        >
          {admin && (
            <AccountSelect
              value={account}
              onChange={(v) => {
                setAccount(v);
                setStart('');
                setEnd('');
              }}
              all
            />
          )}
          <Field label="De">
            {(id) => (
              <Input
                id={id}
                type="date"
                disabled={!effectiveAccount}
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            )}
          </Field>
          <Field label="Até">
            {(id) => (
              <Input
                id={id}
                type="date"
                disabled={!effectiveAccount}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            )}
          </Field>
        </div>
        {!account && (
          <p className="px-4 pb-3 text-sm text-muted-foreground">
            Os campos De e Até ficam desabilitados até você escolher uma conta
            específica.
          </p>
        )}
        {!validDates && (
          <p className="px-4 pb-3 text-sm text-destructive" role="alert">
            A data final deve ser igual ou posterior à inicial.
          </p>
        )}
        <div
          className="mx-4 mb-2 inline-flex rounded-lg bg-muted p-1"
          role="group"
          aria-label="Filtrar transações"
        >
          {[
            ['all', 'Todas as movimentações'],
            ['scheduled', 'Agendadas'],
          ].map(([value, text]) => (
            <button
              type="button"
              aria-pressed={tab === value}
              key={value}
              onClick={() => setTab(value)}
              className={cn(
                'min-h-10 rounded-md px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                tab === value
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {text}
            </button>
          ))}
        </div>
        {validDates && (
          <QueryState query={query} empty={!items.length}>
            <TransactionTable
              items={items}
              onCancel={setCancel}
              onSelect={setSelected}
            />
          </QueryState>
        )}
      </Card>
      <Dialog
        open={open && !draft}
        onOpenChange={setOpen}
        title="Enviar Pix"
        description="Revise os dados antes de confirmar a operação."
      >
        <form
          className="grid gap-4"
          noValidate
          onSubmit={form.handleSubmit((v) => {
            if (invalidBrCode) {
              form.setError('pixKey', {
                message: 'Código Pix Copia e Cola inválido ou incompleto.',
              });
              return;
            }
            if (v.scheduledAt && new Date(v.scheduledAt) <= new Date()) {
              form.setError('scheduledAt', {
                message: 'Escolha uma data futura.',
              });
              return;
            }
            const nextDraft = buildTransferDraft(
              {
                ...v,
                pixKey: parsedCharge ? parsedCharge.pixKey : v.pixKey.trim(),
                ...(parsedCharge ? { pixCode: parsedCharge.rawCode } : {}),
                amount: amountNumber(v.amount),
                scheduledAt: v.scheduledAt
                  ? new Date(v.scheduledAt).toISOString()
                  : '',
              },
              previousDraft.current,
            );
            previousDraft.current = nextDraft;
            setDraft(nextDraft);
          })}
        >
        {admin && (
          <Field
            label="Conta de origem"
            error={form.formState.errors.account?.message}
          >
            {(id) => (
              <AccountSelect
                id={id}
                error={form.formState.errors.account?.message}
                value={form.watch('account')}
                onChange={(v) => {
                  form.setValue('account', v, { shouldValidate: true });
                  if (v) setAccount(v);
                }}
              />
            )}
          </Field>
        )}
          <Field
            label="Chave Pix de destino"
            error={
              form.formState.errors.pixKey?.message ||
              (invalidBrCode
                ? 'Código Pix Copia e Cola inválido ou incompleto.'
                : undefined)
            }
          >
            {(id) => (
              <>
                <Input
                  id={id}
                  type="text"
                  placeholder="Chave Pix ou cole um Pix Copia e Cola"
                  aria-invalid={!!form.formState.errors.pixKey || invalidBrCode}
                  aria-describedby={`${id}-hint ${id}-error`}
                  {...form.register('pixKey')}
                />
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                  Cole um código Pix Copia e Cola para preencher conta e valor
                  automaticamente.
                </p>
              </>
            )}
          </Field>
          {parsedCharge && (
            <div
              role="status"
              className="grid gap-2 rounded-lg border border-primary/30 bg-primary/10 p-3 text-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 font-medium text-primary">
                  <QrCode size={15} aria-hidden /> Cobrança Pix identificada
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => {
                    form.setValue('pixKey', '');
                    form.setValue('amount', '');
                    if (
                      autoFillRef.current?.description &&
                      form.getValues('description') ===
                        autoFillRef.current.description
                    ) {
                      form.setValue('description', '');
                    }
                    autoFillRef.current = null;
                  }}
                >
                  Limpar cobrança
                </Button>
              </div>
              <dl className="grid gap-1 text-xs">
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Conta de destino</dt>
                  <dd className="text-right font-medium text-foreground">
                    {chargeDestinationLabel}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Chave Pix</dt>
                  <dd className="min-w-0 text-right break-all text-foreground">
                    {parsedCharge.pixKey}
                  </dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-muted-foreground">Valor</dt>
                  <dd className="font-semibold text-foreground tabular-nums">
                    {parsedCharge.amount
                      ? money(parsedCharge.amount)
                      : 'Definido pelo pagador'}
                  </dd>
                </div>
                {parsedCharge.description && (
                  <div className="flex justify-between gap-3">
                    <dt className="text-muted-foreground">Descrição</dt>
                    <dd className="text-right text-foreground">
                      {parsedCharge.description}
                    </dd>
                  </div>
                )}
              </dl>
            </div>
          )}
          <Field
            label="Valor (R$)"
            error={form.formState.errors.amount?.message}
          >
            {(id) => (
              <>
                <Input
                  id={id}
                  type="text"
                  inputMode="decimal"
                  placeholder="0,00"
                  readOnly={!!parsedCharge?.amount}
                  className={
                    parsedCharge?.amount
                      ? 'cursor-default bg-muted/50'
                      : undefined
                  }
                  aria-invalid={!!form.formState.errors.amount}
                  aria-describedby={`${id}-hint ${id}-error`}
                  {...form.register('amount')}
                />
                <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                  {parsedCharge?.amount
                    ? 'Valor definido automaticamente pela cobrança Pix.'
                    : 'Permite centavos com vírgula ou ponto (ex.: 10,50).'}
                </p>
              </>
            )}
          </Field>
          {(['description', 'scheduledAt'] as const).map((name) => (
            <Field
              key={name}
              label={
                {
                  description: 'Descrição (opcional)',
                  scheduledAt: 'Agendar para (opcional)',
                }[name]
              }
              error={form.formState.errors[name]?.message}
            >
              {(id) => (
                <Input
                  id={id}
                  type={name === 'scheduledAt' ? 'datetime-local' : 'text'}
                  aria-invalid={!!form.formState.errors[name]}
                  aria-describedby={`${id}-error`}
                  {...form.register(name)}
                />
              )}
            </Field>
          ))}
          <Submit pending={false}>Revisar transferência</Submit>
        </form>
      </Dialog>
      <Dialog
        open={!!draft}
        onOpenChange={(v) => {
          if (!send.isPending && !v) setDraft(undefined);
        }}
        title="Confirmar transferência"
        description="Confira o destino, a conta de origem e o valor."
      >
        {draft && (
          <>
            <Detail
              data={{
                'Conta de origem': draft.account,
                ...(parsedCharge?.merchantName
                  ? { Destinatário: parsedCharge.merchantName }
                  : {}),
                'Chave de destino': draft.pixKey,
                Valor: money(draft.amount),
                Descrição: draft.description || '—',
                Execução: draft.scheduledAt
                  ? date(draft.scheduledAt)
                  : 'Imediata',
              }}
            />
            {send.isError && (
              <p role="alert" className="text-sm text-destructive">
                {/bloquead/i.test(send.error.message)
                  ? `A conta de origem está bloqueada e não pode enviar Pix. Contas bloqueadas por suspeita de fraude só são liberadas pela análise de segurança. (${send.error.message})`
                  : send.error.message}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                variant="outline"
                disabled={send.isPending}
                onClick={() => setDraft(undefined)}
              >
                Editar dados
              </Button>
              <Button
                disabled={send.isPending}
                onClick={() => send.mutate(draft)}
              >
                {send.isPending ? 'Enviando…' : 'Confirmar Pix'}
              </Button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog
        open={!!cancel}
        onOpenChange={(v) => {
          if (!cancelAction.isPending && !v) setCancel(undefined);
        }}
        title="Cancelar transação"
        description="O cancelamento pode provocar estorno. A API verificará se a operação é permitida."
      >
        {cancel && (
          <>
            <Detail data={{ ID: cancel.id, Valor: money(cancel.amount) }} />
            {cancelAction.isError && (
              <p className="text-sm text-destructive" role="alert">
                {cancelAction.error.message}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                variant="destructive"
                disabled={cancelAction.isPending}
                onClick={() => cancelAction.mutate(cancel.id)}
              >
                Confirmar cancelamento
              </Button>
            </div>
          </>
        )}
      </Dialog>
      <Dialog
        open={!!receipt}
        onOpenChange={() => setReceipt(undefined)}
        title={
          receipt?.tx.status === 'SCHEDULED'
            ? 'Transferência agendada'
            : receipt?.tx.type === 'PIX_CHARGE'
              ? 'Cobrança paga'
              : 'Transferência enviada'
        }
        description="Guarde o comprovante com o ID da operação."
      >
        {receipt && (
          <>
            <div className="flex flex-col items-center gap-2 py-2 text-center">
              <span className="flex size-14 items-center justify-center rounded-full bg-primary/15 text-primary">
                <CheckCircle2 size={30} aria-hidden />
              </span>
              <p className="text-3xl font-semibold text-foreground tabular-nums">
                {money(receipt.tx.amount)}
              </p>
              <Badge value={receipt.tx.status} />
            </div>
            {receipt.fraud && receipt.fraud.score > 0 && (
              <div className="grid gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4">
                <p className="flex items-center gap-2 text-sm font-medium text-warning">
                  <TriangleAlert size={16} aria-hidden /> Esta transferência
                  acendeu um alerta de risco
                </p>
                <RiskMeter score={receipt.fraud.score} />
                <RuleList rules={receipt.fraud.triggeredRules} />
              </div>
            )}
            <dl className="grid gap-3 text-sm">
              {[
                ['Destino', receipt.pixKey],
                [
                  'Data e hora',
                  date(receipt.tx.scheduledAt || receipt.tx.createdAt),
                ],
                ...(receipt.tx.paidAt
                  ? [['Pago em', date(receipt.tx.paidAt)] as const]
                  : []),
              ].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd className="min-w-0 text-right break-all text-foreground">
                    {v}
                  </dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4">
                <dt className="text-muted-foreground">ID</dt>
                <dd className="flex min-w-0 items-center text-right text-foreground">
                  <span className="min-w-0 text-xs break-all">
                    {receipt.tx.id}
                  </span>
                  <CopyButton value={receipt.tx.id} />
                </dd>
              </div>
            </dl>
            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => {
                  setReceipt(undefined);
                  openForm();
                }}
              >
                Nova transferência
              </Button>
              <Button onClick={() => setReceipt(undefined)}>Fechar</Button>
            </div>
          </>
        )}
      </Dialog>
      <FraudBlockedDialog
        evaluation={blocked}
        onClose={() => setBlocked(undefined)}
      />
      <Dialog
        open={limitOpen}
        onOpenChange={(v) => {
          if (!limitAction.isPending && !v) setLimitOpen(false);
        }}
        title="Ajustar limite diário"
        description="Defina o limite diário para transferências Pix da conta."
      >
        <form
          className="grid gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            if (!limitAccount) {
              setLimitError('Selecione a conta.');
              return;
            }
            if (!isValidDailyLimit(limitValue)) {
              setLimitError(
                'Informe um valor válido com até duas casas decimais.',
              );
              return;
            }
            setLimitError('');
            limitAction.mutate({
              accountId: limitAccount,
              dailyLimit: amountNumber(limitValue),
            });
          }}
        >
          {admin && (
            <Field label="Conta bancária">
              {(id) => (
                <AccountSelect
                  id={id}
                  value={limitAccount}
                  onChange={(v) => {
                    setLimitAccount(v);
                    const acc = accounts.data?.find((a) => a.id === v);
                    setLimitValue(
                      acc?.dailyLimit ? acc.dailyLimit.replace('.', ',') : '',
                    );
                    if (v) setAccount(v);
                  }}
                />
              )}
            </Field>
          )}
          {currentLimitAcc && (
            <p className="text-xs text-muted-foreground">
              Limite atual:{' '}
              <strong className="text-foreground">
                {currentLimitAcc.dailyLimit === null
                  ? 'Sem limite'
                  : money(currentLimitAcc.dailyLimit)}
              </strong>
            </p>
          )}
          <Field label="Limite diário (R$)" error={limitError}>
            {(id) => (
              <Input
                id={id}
                type="text"
                inputMode="decimal"
                placeholder="0,00"
                value={limitValue}
                onChange={(e) => setLimitValue(e.target.value)}
                required
                aria-invalid={!!limitError}
                aria-describedby={`${id}-error`}
              />
            )}
          </Field>
          {limitAction.isError && (
            <p role="alert" className="text-sm text-destructive">
              {limitAction.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Submit pending={limitAction.isPending}>Salvar limite</Submit>
          </div>
        </form>
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={() => setSelected(undefined)}
        title="Detalhes da transação"
        description="Dados retornados pela API."
      >
        {selected && (
          <Detail
            data={{
              ID: selected.id,
              Valor: money(selected.amount),
              Status: <Badge value={selected.status} />,
              Origem: formatParty(
                selected.senderName,
                selected.senderCpfMasked,
                selected.senderAccountId,
              ),
              Destino: formatParty(
                selected.receiverName,
                selected.receiverCpfMasked,
                selected.receiverAccountId,
              ),
              Descrição: selected.description,
              Data: date(selected.createdAt),
              ...(selected.paidAt ? { 'Pago em': date(selected.paidAt) } : {}),
              Agendamento: date(selected.scheduledAt),
            }}
          />
        )}
      </Dialog>
    </>
  );
}
