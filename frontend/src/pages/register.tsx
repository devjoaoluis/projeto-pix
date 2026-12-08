import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { api, setToken } from '@/services/api';
import { registerSchema } from '@/lib/validation';
import { cpfMask, digits, phoneMask } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/shared';
import { AuthCard, PasswordInput } from '@/components/layout/auth-card';

const FIELDS = {
  name: {
    label: 'Nome completo',
    type: 'text',
    autoComplete: 'name',
  },
  cpf: {
    label: 'CPF',
    type: 'text',
    autoComplete: 'off',
    inputMode: 'numeric' as const,
  },
  email: {
    label: 'E-mail',
    type: 'email',
    autoComplete: 'username',
    spellCheck: false,
  },
  phone: {
    label: 'Telefone',
    type: 'tel',
    autoComplete: 'tel',
    inputMode: 'tel' as const,
  },
} as const;

export default function RegisterPage({
  onRegister,
}: {
  onRegister: () => void;
}) {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      cpf: '',
      email: '',
      phone: '',
      password: '',
    },
  });
  const busy = form.formState.isSubmitting;

  const submit = form.handleSubmit(async (values) => {
    setError('');
    try {
      const { accessToken } = await api.register({
        name: values.name.trim(),
        cpf: digits(values.cpf),
        email: values.email.trim(),
        phone: digits(values.phone),
        password: values.password,
      });
      setToken(accessToken);
      toast.success('Usuário cadastrado com sucesso.');
      navigate('/', { replace: true });
      onRegister();
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Falha no cadastro.';
      setError(message);
      toast.error(message);
    }
  });

  const passwordError = form.formState.errors.password?.message;

  return (
    <AuthCard
      title="Cadastrar"
      description="Crie sua conta para acessar o painel Pix."
    >
      <form onSubmit={submit} noValidate className="grid gap-4">
        {(['name', 'cpf', 'email', 'phone'] as const).map((name) => {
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
                  autoFocus={name === 'name'}
                  {...meta}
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
          );
        })}
        <Field label="Senha" error={passwordError}>
          {(id) => (
            <>
              <PasswordInput
                id={id}
                required
                minLength={6}
                maxLength={128}
                autoComplete="new-password"
                aria-invalid={!!passwordError}
                aria-describedby={
                  passwordError ? `${id}-hint ${id}-error` : `${id}-hint`
                }
                {...form.register('password')}
              />
              <p id={`${id}-hint`} className="text-xs text-muted-foreground">
                Mínimo de 6 caracteres.
              </p>
            </>
          )}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="grid gap-2">
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Cadastrando...' : 'Cadastrar'}
          </Button>
          <Button variant="outline" className="w-full" asChild>
            <Link to="/">Voltar para o login</Link>
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}
