import { useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { api, setToken } from '@/services/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/shared';
import { AuthCard, PasswordInput } from '@/components/layout/auth-card';

// A API exige JWT em todas as rotas: este painel entra com e-mail e senha.
export default function LoginPage({ onLogin }: { onLogin: () => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const { accessToken } = await api.login(email.trim(), password);
      setToken(accessToken);
      onLogin();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Falha no login.';
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthCard title="Entrar">
      <form onSubmit={submit} className="grid gap-4">
        <Field label="E-mail">
          {(id) => (
            <Input
              id={id}
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          )}
        </Field>
        <Field label="Senha">
          {(id) => (
            <PasswordInput
              id={id}
              name="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          )}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <div className="grid gap-2">
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? 'Entrando...' : 'Entrar'}
          </Button>
          <Button variant="outline" className="w-full" asChild>
            <Link to="/cadastro">Cadastrar</Link>
          </Button>
        </div>
      </form>
    </AuthCard>
  );
}
