import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Plus, Trash2 } from 'lucide-react';
import { useAction, useLookup, useUsers } from '@/hooks/use-api';
import { api, getUserId, isAdmin } from '@/services/api';
import type { User } from '@/types/api';
import { userSchema } from '@/lib/validation';
import { cpfMask, phoneMask, digits, date, initials } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Table, TableCell, TableHead, TableRow } from '@/components/ui/table';
import {
  Confirm,
  Detail,
  Field,
  PageTitle,
  QueryState,
  SearchInput,
  Submit,
} from '@/components/shared';

export default function UsersPage() {
  const admin = isAdmin();
  const currentUserId = getUserId();
  const query = useUsers();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<User>();
  const form = useForm({
    resolver: zodResolver(userSchema),
    defaultValues: { name: '', cpf: '', email: '', phone: '' },
  });
  const create = useAction(api.createUser, () => {
    setOpen(false);
    form.reset();
  });
  const remove = useAction(
    (id: string) => api.removeUser(id),
    () => setSelected(undefined),
  );
  const lookup = useLookup(async (id: string) => {
    setSelected(await api.user(id));
  });
  const items =
    query.data?.filter((u) =>
      `${u.name} ${u.cpf} ${u.email} ${u.id}`
        .toLowerCase()
        .includes(search.toLowerCase()),
    ) || [];
  return (
    <>
      <PageTitle
        title="Usuários"
        description="Pessoas que fazem parte da sua operação."
        action={
          <Button onClick={() => setOpen(true)}>
            <Plus size={17} /> Novo usuário
          </Button>
        }
      />
      <Card>
        <div className="flex flex-wrap items-center gap-3 border-b border-border p-4">
          <SearchInput
            value={search}
            onChange={setSearch}
            placeholder="Buscar por nome, CPF, e-mail ou ID"
          />
          <span className="text-sm text-muted-foreground">
            {items.length} usuários
          </span>
        </div>
        <QueryState
          query={query}
          empty={!items.length}
          emptyTitle={
            search ? 'Nenhum usuário encontrado' : 'Nenhum usuário ainda'
          }
          emptyDescription={
            search
              ? 'Tente buscar por outro nome, CPF, e-mail ou ID.'
              : 'Cadastre o primeiro usuário para criar contas e chaves Pix.'
          }
          emptyAction={
            !search && (
              <Button onClick={() => setOpen(true)}>
                <Plus size={17} /> Novo usuário
              </Button>
            )
          }
        >
          <Table>
            <thead>
              <TableRow className="hover:bg-transparent">
                <TableHead>Usuário</TableHead>
                <TableHead>CPF</TableHead>
                <TableHead>Contato</TableHead>
                <TableHead>Cadastro</TableHead>
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </thead>
            <tbody>
              {items.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span
                        aria-hidden
                        className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/15 text-xs font-semibold text-primary"
                      >
                        {initials(u.name)}
                      </span>
                      <strong className="font-medium">{u.name}</strong>
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {cpfMask(u.cpf)}
                  </TableCell>
                  <TableCell>
                    <div>{u.email}</div>
                    <div className="text-xs text-muted-foreground">
                      {phoneMask(u.phone)}
                    </div>
                  </TableCell>
                  <TableCell>{date(u.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <div className="inline-flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={lookup.isPending}
                        onClick={() => lookup.mutate(u.id)}
                      >
                        Ver detalhes
                      </Button>
                      {admin &&
                        (u.id === currentUserId ? (
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled
                            title="Não é possível remover o próprio usuário logado"
                          >
                            <Trash2 size={14} aria-hidden /> Remover
                          </Button>
                        ) : (
                          <Confirm
                            danger
                            title="Remover usuário"
                            description={`Tem certeza que deseja remover ${u.name}? Contas bancárias, chaves Pix e registros vinculados também serão excluídos.`}
                            onConfirm={() => remove.mutateAsync(u.id)}
                            trigger={
                              <Button
                                variant="destructive"
                                size="sm"
                                disabled={remove.isPending}
                              >
                                <Trash2 size={14} aria-hidden /> Remover
                              </Button>
                            }
                          />
                        ))}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </tbody>
          </Table>
        </QueryState>
      </Card>
      <Dialog open={open} onOpenChange={setOpen} title="Novo usuário">
        <form
          onSubmit={form.handleSubmit((v) =>
            create.mutate({ ...v, cpf: digits(v.cpf), phone: digits(v.phone) }),
          )}
          className="grid gap-4"
        >
          {(['name', 'cpf', 'email', 'phone'] as const).map((name) => (
            <Field
              key={name}
              label={
                {
                  name: 'Nome completo',
                  cpf: 'CPF',
                  email: 'E-mail',
                  phone: 'Telefone',
                }[name]
              }
              error={form.formState.errors[name]?.message}
            >
              {(id) => (
                <Input
                  id={id}
                  type={name === 'email' ? 'email' : 'text'}
                  autoComplete={
                    { name: 'name', cpf: 'off', email: 'email', phone: 'tel' }[
                      name
                    ]
                  }
                  aria-invalid={!!form.formState.errors[name]}
                  aria-describedby={`${id}-error`}
                  {...form.register(name, {
                    onChange: (e) => {
                      if (name === 'cpf')
                        form.setValue(name, cpfMask(e.target.value));
                      if (name === 'phone')
                        form.setValue(name, phoneMask(e.target.value));
                    },
                  })}
                />
              )}
            </Field>
          ))}
          {create.isError && (
            <p className="text-sm text-destructive" role="alert">
              {create.error.message}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Submit pending={create.isPending}>Cadastrar usuário</Submit>
          </div>
        </form>
      </Dialog>
      <Dialog
        open={!!selected}
        onOpenChange={() => setSelected(undefined)}
        title="Detalhes do usuário"
      >
        {selected && (
          <Detail
            data={{
              Nome: selected.name,
              ID: selected.id,
              CPF: cpfMask(selected.cpf),
              'E-mail': selected.email,
              Telefone: phoneMask(selected.phone),
              Cadastro: date(selected.createdAt),
            }}
          />
        )}
      </Dialog>
    </>
  );
}
