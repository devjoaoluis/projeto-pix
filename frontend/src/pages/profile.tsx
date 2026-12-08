import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useAction, useCurrentUser } from '@/hooks/use-api';
import { api, isAdmin } from '@/services/api';
import { updateUserSchema } from '@/lib/validation';
import { cpfMask, date, digits, initials, phoneMask } from '@/lib/utils';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Detail, Field, PageTitle, QueryState, Submit } from '@/components/shared';

const FIELDS = {
  name: {
    label: 'Nome completo',
    type: 'text',
    autoComplete: 'name',
  },
  email: {
    label: 'E-mail',
    type: 'email',
    autoComplete: 'email',
    spellCheck: false,
  },
  phone: {
    label: 'Telefone',
    type: 'tel',
    autoComplete: 'tel',
    inputMode: 'tel' as const,
  },
} as const;

export default function ProfilePage() {
  const query = useCurrentUser();
  const admin = isAdmin();
  const form = useForm({
    resolver: zodResolver(updateUserSchema),
    defaultValues: { name: '', email: '', phone: '' },
  });

  useEffect(() => {
    if (!query.data) return;
    form.reset({
      name: query.data.name,
      email: query.data.email,
      phone: phoneMask(query.data.phone),
    });
  }, [query.data, form]);

  const update = useAction(
    (body: { name: string; email: string; phone: string }) =>
      api.updateUser(query.data!.id, body),
  );

  const user = query.data;

  return (
    <>
      <PageTitle
        title="Meu perfil"
        description="Visualize e atualize os seus dados cadastrais."
      />
      <QueryState query={query} empty={!user}>
        {user && (
          <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Card className="p-6">
              <div className="mb-6 flex items-center gap-3">
                <span
                  aria-hidden
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-primary/15 text-sm font-semibold text-primary"
                >
                  {initials(user.name)}
                </span>
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-foreground">
                    {user.name}
                  </h2>
                  <p className="truncate text-sm text-muted-foreground">
                    {user.email}
                  </p>
                </div>
              </div>
              <form
                noValidate
                onSubmit={form.handleSubmit((v) =>
                  update.mutate({
                    name: v.name.trim(),
                    email: v.email.trim(),
                    phone: digits(v.phone),
                  }),
                )}
                className="grid gap-4"
              >
                {(['name', 'email', 'phone'] as const).map((name) => {
                  const meta = FIELDS[name];
                  const fieldError = form.formState.errors[name]?.message;
                  return (
                    <Field key={name} label={meta.label} error={fieldError}>
                      {(id) => (
                        <Input
                          id={id}
                          required
                          aria-invalid={!!fieldError}
                          aria-describedby={fieldError ? `${id}-error` : undefined}
                          {...meta}
                          {...form.register(name, {
                            onChange: (e) => {
                              if (name === 'phone')
                                form.setValue(name, phoneMask(e.target.value));
                            },
                          })}
                        />
                      )}
                    </Field>
                  );
                })}
                {update.isError && (
                  <p className="text-sm text-destructive" role="alert">
                    {update.error.message}
                  </p>
                )}
                <div className="flex justify-end">
                  <Submit pending={update.isPending}>Salvar alterações</Submit>
                </div>
              </form>
            </Card>
            <Card className="h-fit p-6">
              <h2 className="mb-4 text-base font-semibold text-foreground">
                Dados da conta
              </h2>
              <Detail
                data={{
                  ID: user.id,
                  CPF: cpfMask(user.cpf),
                  Perfil: admin ? 'Administrador' : 'Usuário',
                  Cadastro: date(user.createdAt),
                }}
              />
            </Card>
          </div>
        )}
      </QueryState>
    </>
  );
}
