import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { ArrowLeftRight, KeyRound, Plus, Shuffle } from 'lucide-react';
import { api, isAdmin } from '@/services/api';
import { useAccounts, useAction } from '@/hooks/use-api';
import { useSelectedAccount } from '@/hooks/use-selected-account';
import type { PixKey } from '@/types/api';
import { AccountSelect } from '@/components/account-select';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge, label } from '@/components/ui/badge';
import { Dialog } from '@/components/ui/dialog';
import { ActionMenu } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import {
  CopyButton,
  Field,
  PageTitle,
  QueryState,
  Submit,
} from '@/components/shared';

export default function KeysPage() {
  const admin = isAdmin();
  const accounts = useAccounts();
  const [account, setAccount] = useSelectedAccount();
  const effectiveAccount = admin ? account : (accounts.data?.[0]?.id ?? '');
  const navigate = useNavigate();
  const client = useQueryClient();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [target, setTarget] = useState('');
  const [op, setOp] = useState<{
    key: PixKey;
    action: string;
    title: string;
  }>();
  const query = useQuery({
    queryKey: ['keys', effectiveAccount],
    queryFn: () => api.keys(effectiveAccount),
    enabled: !!effectiveAccount,
  });
  const transferTo = (key: string) =>
    `/transferencias?novo=1&chave=${encodeURIComponent(key)}&conta=${effectiveAccount}`;
  const create = useMutation({
    mutationFn: (random: boolean) =>
      api.createKey(effectiveAccount, random ? undefined : value),
    onSuccess: async (created) => {
      setOpen(false);
      setValue('');
      toast.success(`Chave criada: ${created.key}`, {
        action: {
          label: 'Transferir para esta chave',
          onClick: () => navigate(transferTo(created.key)),
        },
        duration: 10000,
      });
      await client.invalidateQueries();
    },
    onError: (error: Error) => toast.error(error.message, { duration: 8000 }),
  });
  const action = useAction(
    async () => {
      if (!op) return;
      if (op.action === 'delete')
        return api.removeKey(effectiveAccount, op.key.id);
      return api.keyAction(
        effectiveAccount,
        op.key.id,
        op.action,
        op.action === ''
          ? { key: value || undefined, newBankAccountId: target || undefined }
          : op.action === 'suspend'
            ? { reason: value || undefined }
            : undefined,
      );
    },
    () => setOp(undefined),
  );
  function choose(key: PixKey, action: string, title: string) {
    setOp({ key, action, title });
    setValue(action === '' ? key.key : '');
    setTarget('');
  }
  const startCreate = () => {
    setValue('');
    setOpen(true);
  };
  const hasSuspended = !!query.data?.some((k) => k.suspendedReason);
  return (
    <>
      <PageTitle
        title="Chaves Pix"
        description="Suas conexões para enviar e receber."
        action={
          <Button disabled={!effectiveAccount} onClick={startCreate}>
            <Plus size={17} /> Adicionar chave
          </Button>
        }
      />
      <Card>
        {(admin || effectiveAccount) && (
          <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
            {admin && (
              <div className="w-full max-w-sm">
                <AccountSelect value={account} onChange={setAccount} />
              </div>
            )}
            {effectiveAccount && (
              <span className="text-sm text-muted-foreground">
                {query.data?.length || 0} chaves
              </span>
            )}
          </div>
        )}
        {effectiveAccount ? (
          <QueryState
            query={query}
            empty={!query.data?.length}
            emptyTitle="Nenhuma chave Pix nesta conta"
            emptyDescription="Cadastre uma chave para receber transferências com facilidade."
            emptyAction={
              <Button onClick={startCreate}>
                <Plus size={17} /> Adicionar chave
              </Button>
            }
          >
            <Table>
              <thead>
                <TableRow className="hover:bg-transparent">
                  <TableHead>Chave</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Status</TableHead>
                  {hasSuspended && <TableHead>Motivo da suspensão</TableHead>}
                  <TableHead>
                    <span className="sr-only">Ações</span>
                  </TableHead>
                </TableRow>
              </thead>
              <tbody>
                {query.data?.map((k) => (
                  <TableRow key={k.id}>
                    <TableCell>
                      <span className="flex items-center gap-1">
                        <span
                          className="max-w-48 truncate font-mono text-[13px] sm:max-w-72"
                          title={k.key}
                        >
                          {k.key}
                        </span>
                        <CopyButton value={k.key} />
                      </span>
                    </TableCell>
                    <TableCell>{label(k.type)}</TableCell>
                    <TableCell>
                      <Badge value={k.status} />
                    </TableCell>
                    {hasSuspended && (
                      <TableCell>{k.suspendedReason || '—'}</TableCell>
                    )}
                    <TableCell className="text-right">
                      {k.status === 'ACTIVE' && (
                        <Button asChild variant="ghost" size="sm">
                          <Link to={transferTo(k.key)}>
                            <ArrowLeftRight aria-hidden /> Transferir para esta
                            chave
                          </Link>
                        </Button>
                      )}
                      <ActionMenu
                        items={[
                          {
                            label: 'Editar chave / conta',
                            action: () => choose(k, '', 'Editar chave'),
                          },
                          {
                            label: 'Gerar novo valor aleatório',
                            action: () =>
                              choose(
                                k,
                                'random',
                                'Substituir por chave aleatória',
                              ),
                          },
                          ...(k.status === 'ACTIVE'
                            ? [
                                {
                                  label: 'Suspender',
                                  action: () =>
                                    choose(k, 'suspend', 'Suspender chave'),
                                },
                              ]
                            : [
                                {
                                  label: 'Desbloquear',
                                  action: () =>
                                    choose(k, 'unblock', 'Desbloquear chave'),
                                },
                              ]),
                          {
                            label: 'Remover',
                            danger: true,
                            action: () => choose(k, 'delete', 'Remover chave'),
                          },
                        ]}
                      />
                    </TableCell>
                  </TableRow>
                ))}
              </tbody>
            </Table>
          </QueryState>
        ) : admin ? (
          <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
            <div className="mb-1 rounded-full bg-muted p-3">
              <KeyRound className="size-6 text-muted-foreground" />
            </div>
            <strong className="text-foreground">Selecione uma conta</strong>
            <p className="max-w-sm text-sm text-muted-foreground">
              Escolha uma conta acima para consultar e gerenciar as chaves Pix
              vinculadas a ela.
            </p>
          </div>
        ) : (
          <QueryState
            query={accounts}
            empty={!accounts.data?.length}
            emptyTitle="Nenhuma conta bancária vinculada"
            emptyDescription="Crie sua conta bancária antes de cadastrar e gerenciar chaves Pix."
            emptyAction={
              <Button asChild>
                <Link to="/contas">Ir para contas bancárias</Link>
              </Button>
            }
          >
            <span />
          </QueryState>
        )}
      </Card>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        title="Adicionar chave Pix"
        description="O tipo é identificado automaticamente pela API."
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate(false);
          }}
        >
          <Field label="CPF, CNPJ, e-mail ou telefone internacional">
            {(id) => (
              <Input
                id={id}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="Ex.: nome@email.com ou +5511999999999"
              />
            )}
          </Field>
          {create.isError && (
            <p className="text-sm text-destructive" role="alert">
              {create.error.message}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button
              variant="outline"
              disabled={create.isPending}
              onClick={() => create.mutate(true)}
            >
              <Shuffle size={16} /> Chave aleatória
            </Button>
            <Submit pending={create.isPending}>Cadastrar</Submit>
          </div>
        </form>
      </Dialog>
      <Dialog
        open={!!op}
        onOpenChange={(v) => {
          if (!action.isPending && !v) setOp(undefined);
        }}
        title={op?.title || ''}
        description={`Confirme a operação para a chave ${op?.key.key || ''}.`}
      >
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            action.mutate();
          }}
        >
          {op?.action === '' && (
            <>
              <Field label="Valor da chave">
                {(id) => (
                  <Input
                    id={id}
                    required
                    value={value}
                    onChange={(e) => setValue(e.target.value)}
                  />
                )}
              </Field>
              {admin && (
                <Field label="Transferir para outra conta (opcional)">
                  {(id) => (
                    <AccountSelect id={id} value={target} onChange={setTarget} />
                  )}
                </Field>
              )}
            </>
          )}
          {op?.action === 'suspend' && (
            <Field label="Motivo (opcional)">
              {(id) => (
                <Input
                  id={id}
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              )}
            </Field>
          )}
          {action.isError && (
            <p className="text-sm text-destructive" role="alert">
              {action.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Submit pending={action.isPending}>Confirmar</Submit>
          </div>
        </form>
      </Dialog>
    </>
  );
}
