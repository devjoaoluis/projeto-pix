import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { api, isAdmin } from '@/services/api';
import { toast } from 'sonner';
import { useAccounts, useAction, useLookup, useUsers } from '@/hooks/use-api';
import { chargeSchema, amountNumber } from '@/lib/validation';
import type { Transaction } from '@/types/api';
import { date, money, shortId } from '@/lib/utils';
import { AccountSelect } from '@/components/account-select';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import {
  Table,
  TableCell,
  TableHead,
  TableRow,
  amountClass,
} from '@/components/ui/table';
import {
  Confirm,
  CopyButton,
  Detail,
  Field,
  PageTitle,
  QueryState,
  Submit,
  copy,
} from '@/components/shared';

export default function ChargesPage() {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<Transaction>();
  const [id, setId] = useState('');
  const client = useQueryClient();
  const admin = isAdmin();
  const accounts = useAccounts();
  const users = useUsers();
  const firstAccountId = accounts.data?.[0]?.id ?? '';
  const query = useQuery({
    queryKey: ['transactions', admin ? 'all' : firstAccountId],
    queryFn: () =>
      admin ? api.transactions() : api.transactions(firstAccountId),
    enabled: admin || !!firstAccountId,
  });
  const items = query.data?.filter((t) => t.type === 'PIX_CHARGE') || [];
  const status = useQuery({
    queryKey: ['charge', selected?.id],
    queryFn: () => api.chargeStatus(selected!.id),
    enabled: !!selected,
    refetchInterval: (query) =>
      (query.state.data?.status || selected?.status) === 'PENDING'
        ? 10000
        : false,
  });
  const current = status.data || selected;
  const form = useForm({
    resolver: zodResolver(chargeSchema),
    defaultValues: { bankAccountId: '', amount: '', description: '' },
  });
  useEffect(() => {
    if (!admin && firstAccountId && !form.getValues('bankAccountId')) {
      form.setValue('bankAccountId', firstAccountId);
    }
  }, [admin, firstAccountId, form]);
  const create = useAction(
    async (v: {
      bankAccountId: string;
      amount: number;
      description: string;
    }) => {
      return api.charge(v);
    },
    (charge) => {
      setOpen(false);
      setSelected(charge);
      form.reset({
        bankAccountId: !admin ? firstAccountId : '',
        amount: '',
        description: '',
      });
    },
  );
  const lookup = useLookup(async (id: string) => {
    const charge = await api.chargeStatus(id.trim());
    if (charge.type !== 'PIX_CHARGE')
      throw new Error('O ID informado não corresponde a uma cobrança.');
    setSelected(charge);
  });
  const simulate = useAction(async () => {
    if (!current) return;
    const updated = await api.simulate(current.id);
    setSelected(updated);
    client.setQueryData(['charge', updated.id], updated);
    await client.invalidateQueries({ queryKey: ['accounts'] });
    const account = accounts.data?.find(
      (a) => a.id === (updated.receiverAccountId ?? updated.bankAccountId),
    );
    const owner = users.data?.find((u) => u.id === account?.userId);
    toast.success(
      `Pagamento simulado: ${money(updated.amount)} creditado na conta de ${owner?.name ?? 'titular'}`,
    );
  });
  return (
    <>
      <PageTitle
        title="Cobranças Pix"
        description="Gere cobranças e acompanhe seus pagamentos."
        action={
          <Button
            disabled={!admin && !firstAccountId}
            onClick={() => setOpen(true)}
          >
            <Plus size={17} /> Nova cobrança
          </Button>
        }
      />
      <Card>
        <form
          className="flex flex-wrap items-center gap-3 border-b border-border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            lookup.mutate(id);
          }}
        >
          <Input
            aria-label="ID da cobrança"
            placeholder="Consultar cobrança pelo ID"
            required
            className="max-w-sm flex-1"
            value={id}
            onChange={(e) => setId(e.target.value)}
          />
          <Button variant="outline" type="submit" disabled={lookup.isPending}>
            Consultar status
          </Button>
        </form>
        <QueryState
          query={admin || firstAccountId ? query : accounts}
          empty={!items.length}
          emptyTitle="Nenhuma cobrança ainda"
          emptyDescription="Gere uma cobrança Pix para receber pagamentos por QR Code ou Copia e Cola."
          emptyAction={
            (admin || firstAccountId) && (
              <Button onClick={() => setOpen(true)}>
                <Plus size={17} /> Gerar cobrança
              </Button>
            )
          }
        >
          <Table>
            <thead>
              <TableRow className="hover:bg-transparent">
                <TableHead>Descrição</TableHead>
                <TableHead>Criada em</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </thead>
            <tbody>
              {items.map((t) => (
                <TableRow key={t.id}>
                  <TableCell>
                    <div className="font-medium">
                      {t.description || 'Cobrança Pix'}
                    </div>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground">
                      <span title={t.id}>{shortId(t.id)}</span>
                      <CopyButton value={t.id} />
                    </div>
                  </TableCell>
                  <TableCell>{date(t.createdAt)}</TableCell>
                  <TableCell className={amountClass}>
                    {money(t.amount)}
                  </TableCell>
                  <TableCell>
                    <Badge value={t.status} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setSelected(t)}
                    >
                      Ver cobrança
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </QueryState>
      </Card>
      <Dialog open={open} onOpenChange={setOpen} title="Nova cobrança Pix">
        <form
          className="grid gap-4"
          onSubmit={form.handleSubmit((v) =>
            create.mutate({ ...v, amount: amountNumber(v.amount) }),
          )}
        >
          {admin && (
            <Field
              label="Conta recebedora"
              error={form.formState.errors.bankAccountId?.message}
            >
              {(id) => (
                <AccountSelect
                  id={id}
                  error={form.formState.errors.bankAccountId?.message}
                  value={form.watch('bankAccountId')}
                  onChange={(v) =>
                    form.setValue('bankAccountId', v, { shouldValidate: true })
                  }
                />
              )}
            </Field>
          )}
          {(['amount', 'description'] as const).map((name) => (
            <Field
              key={name}
              label={name === 'amount' ? 'Valor (R$)' : 'Descrição (opcional)'}
              error={form.formState.errors[name]?.message}
            >
              {(id) => (
                <Input
                  id={id}
                  inputMode={name === 'amount' ? 'decimal' : undefined}
                  aria-describedby={`${id}-error`}
                  aria-invalid={!!form.formState.errors[name]}
                  {...form.register(name)}
                />
              )}
            </Field>
          ))}
          {create.isError && (
            <p role="alert" className="text-sm text-destructive">
              {create.error.message}
            </p>
          )}
          <Submit pending={create.isPending}>Gerar cobrança</Submit>
        </form>
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={() => setSelected(undefined)}
        title="Detalhes da cobrança"
        description="Cobrança de simulação gerada pela API do Projeto Pix."
      >
        {current && (
          <>
            <Detail
              data={{
                ID: current.id,
                Valor: money(current.amount),
                Status: <Badge value={current.status} />,
                Descrição: current.description,
                ...(current.paidAt ? { 'Pago em': date(current.paidAt) } : {}),
              }}
            />
            <QueryState query={status}>
              <span />
            </QueryState>
            {current.pixCode && (
              <div className="grid justify-items-center gap-3">
                <div className="rounded-lg bg-white p-3">
                  <QRCodeSVG
                    value={current.pixCode}
                    size={208}
                    marginSize={2}
                    title="QR Code da cobrança Pix"
                  />
                </div>
                <div className="grid w-full gap-1.5">
                  <label
                    htmlFor="pix-code"
                    className="text-sm font-medium text-foreground"
                  >
                    Pix Copia e Cola
                  </label>
                  <Textarea
                    id="pix-code"
                    aria-label="Código Pix"
                    readOnly
                    className="font-mono text-xs"
                    value={current.pixCode}
                  />
                  <Button
                    variant="outline"
                    onClick={() => void copy(current.pixCode!)}
                  >
                    Copiar código
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    O backend gera um código simulado. Use no ambiente de
                    demonstração.
                  </p>
                </div>
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => void status.refetch()}>
                Atualizar status
              </Button>
              {current.status === 'PENDING' && (
                <Confirm
                  title="Simular pagamento"
                  description="A API marcará esta cobrança como paga e creditará o valor no saldo da conta recebedora. Simular duas vezes não credita duas vezes."
                  onConfirm={() => simulate.mutateAsync()}
                  trigger={<Button>Simular pagamento</Button>}
                />
              )}
            </div>
          </>
        )}
      </Dialog>
    </>
  );
}
