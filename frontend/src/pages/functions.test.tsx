// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import type { ReactElement } from 'react';
import { api, clearToken, getToken, setToken } from '@/services/api';
import { buildSampleBrCode } from '@/lib/pix-brcode.test';
import UsersPage from './users';
import AccountsPage from './accounts';
import KeysPage from './keys';
import TransfersPage from './transfers';
import ChargesPage from './charges';
import ReportsPage from './reports';
import NotificationsPage from './notifications';
import Dashboard from './dashboard';
import HomePage from './home';
import App from '@/App';

vi.mock('@/services/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services/api')>();
  return {
    ...original,
    api: Object.fromEntries(
      Object.keys(original.api).map((key) => [key, vi.fn()]),
    ),
  };
});
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
const user = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Pessoa Teste',
  cpf: '52998224725',
  email: 'teste@example.com',
  phone: '11999999999',
  createdAt: '2026-11-24T12:00:00Z',
};
const account = {
  id: '22222222-2222-4222-8222-222222222222',
  userId: user.id,
  balance: '100.00',
  status: 'ACTIVE' as const,
  blockedReason: null,
  blockedAt: null,
  dailyLimit: null,
  createdAt: user.createdAt,
  updatedAt: user.createdAt,
};
const key = {
  id: '33333333-3333-4333-8333-333333333333',
  bankAccountId: account.id,
  key: 'chave@example.com',
  type: 'EMAIL' as const,
  status: 'ACTIVE' as const,
  suspendedReason: null,
  suspendedAt: null,
  createdAt: user.createdAt,
};
const transaction = {
  id: '44444444-4444-4444-8444-444444444444',
  bankAccountId: null,
  senderAccountId: account.id,
  receiverAccountId: 'outro',
  amount: '10.50',
  description: 'Pagamento de teste',
  type: 'TRANSFER',
  status: 'COMPLETED',
  pixCode: null,
  createdAt: user.createdAt,
  scheduledAt: null,
};
const report = {
  id: '55555555-5555-4555-8555-555555555555',
  userId: user.id,
  type: 'USER' as const,
  startDate: null,
  endDate: null,
  totalTransactions: 1,
  totalSent: '10.50',
  totalReceived: '0.00',
  createdAt: user.createdAt,
};
function jwtForRole(role: string) {
  const payload = btoa(JSON.stringify({ sub: user.id, email: user.email, role }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  return `header.${payload}.signature`;
}
let client: QueryClient;
beforeEach(() => {
  vi.resetAllMocks();
  setToken(jwtForRole('ADMIN'));
  vi.mocked(api.me).mockResolvedValue(user);
  vi.mocked(api.users).mockResolvedValue([user]);
  vi.mocked(api.accounts).mockResolvedValue([account]);
  vi.mocked(api.accountByUser).mockResolvedValue(account);
  vi.mocked(api.transactions).mockResolvedValue([transaction]);
  vi.mocked(api.notifications).mockResolvedValue([]);
  vi.mocked(api.keys).mockResolvedValue([key]);
  vi.mocked(api.reports).mockResolvedValue([report]);
  vi.mocked(api.account).mockResolvedValue(account);
  vi.mocked(api.balance).mockResolvedValue({
    bankAccountId: account.id,
    balance: account.balance,
  });
  client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
});
afterEach(() => {
  cleanup();
  client.clear();
});
function mount(page: ReactElement) {
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>{page}</MemoryRouter>
    </QueryClientProvider>,
  );
}
async function menu(label: string) {
  fireEvent.keyDown(
    await screen.findByRole('button', { name: 'Abrir ações' }),
    { key: 'Enter' },
  );
  fireEvent.click(await screen.findByRole('menuitem', { name: label }));
}
function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label, { exact: true }), {
    target: { value },
  });
}
async function selectAccount() {
  const select = await screen.findByRole('combobox', {
    name: 'Conta bancária',
  });
  await waitFor(() =>
    expect(within(select).getAllByRole('option').length).toBeGreaterThan(1),
  );
  fireEvent.change(select, { target: { value: account.id } });
}

describe('funcionalidades disponíveis nas telas', () => {
  it.each([
    ['/', 'Visão geral'],
    ['/usuarios', 'Usuários'],
    ['/contas', 'Contas bancárias'],
    ['/chaves', 'Chaves Pix'],
    ['/transferencias', 'Transferências'],
    ['/cobrancas', 'Cobranças Pix'],
    ['/notificacoes', 'Notificações'],
    ['/relatorios', 'Relatórios'],
    ['/demonstracao', 'Cena de fraude'],
  ])(
    'rota %s abre a tela e mantém as nove áreas na navegação para admin',
    async (path, title) => {
      setToken(jwtForRole('ADMIN'));
      render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[path]}>
            <App />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      expect(await screen.findByRole('heading', { name: title })).toBeTruthy();
      expect(
        within(
          screen.getByRole('navigation', { name: 'Navegação principal' }),
        ).getAllByRole('link'),
      ).toHaveLength(9);
    },
  );
  it.each(['/usuarios', '/demonstracao'])(
    'usuário sem cargo admin acessa a home Início, é redirecionado de %s e não vê Visão geral, Usuários nem Demonstração',
    async (path) => {
      setToken(jwtForRole('USER'));
      render(
        <QueryClientProvider client={client}>
          <MemoryRouter initialEntries={[path]}>
            <App />
          </MemoryRouter>
        </QueryClientProvider>,
      );
      expect(await screen.findByRole('heading', { name: 'Início' })).toBeTruthy();
      await screen.findByText(/100,00/);
      const nav = within(
        screen.getByRole('navigation', { name: 'Navegação principal' }),
      );
      expect(nav.getAllByRole('link')).toHaveLength(7);
      expect(nav.getByRole('link', { name: 'Início' })).toBeTruthy();
      expect(nav.queryByRole('link', { name: 'Visão geral' })).toBeNull();
      expect(nav.queryByRole('link', { name: 'Usuários' })).toBeNull();
      expect(nav.queryByRole('link', { name: 'Demonstração' })).toBeNull();
      expect(
        screen.queryByRole('region', { name: 'Roteiro da demo' }),
      ).toBeNull();
    },
  );
  it('home do usuário normal exibe o saldo disponível da conta e orienta quando não há conta', async () => {
    setToken(jwtForRole('USER'));
    vi.mocked(api.accountByUser).mockResolvedValue({
      ...account,
      balance: '543.21',
    });
    mount(<HomePage />);
    expect(await screen.findByText('Saldo disponível')).toBeTruthy();
    await screen.findByText(/543,21/);
    expect(api.accounts).not.toHaveBeenCalled();
    expect(api.accountByUser).toHaveBeenCalledWith(user.id);
    expect(
      screen.getByRole('link', { name: 'Enviar Pix' }).getAttribute('href'),
    ).toBe('/transferencias');
    cleanup();

    vi.mocked(api.accountByUser).mockResolvedValue(
      undefined as unknown as typeof account,
    );
    mount(<HomePage />);
    expect(
      await screen.findByText('Você ainda não tem uma conta bancária'),
    ).toBeTruthy();
    expect(
      screen.getByRole('link', { name: 'Criar minha conta' }).getAttribute('href'),
    ).toBe('/contas');
  });
  it('visão geral mostra o saldo retornado e os atalhos', async () => {
    mount(<Dashboard />);
    await screen.findByText(/100,00/);
    expect(
      screen.getByRole('link', { name: 'Enviar Pix' }).getAttribute('href'),
    ).toBe('/transferencias');
    expect(api.accounts).toHaveBeenCalled();
  });
  it('usuários cadastra dados sem máscaras', async () => {
    vi.mocked(api.createUser).mockResolvedValue(user);
    mount(<UsersPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Novo usuário' }));
    fill('Nome completo', user.name);
    fill('CPF', '529.982.247-25');
    fill('E-mail', user.email);
    fill('Telefone', '(11) 99999-9999');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar usuário' }));
    await waitFor(() =>
      expect(api.createUser).toHaveBeenCalledWith(
        {
          name: user.name,
          cpf: user.cpf,
          email: user.email,
          phone: user.phone,
        },
        expect.anything(),
      ),
    );
  });
  it('administrador confirma remoção de outro usuário e não pode remover a si mesmo', async () => {
    const otherUser = {
      ...user,
      id: '99999999-9999-4999-8999-999999999999',
      name: 'Maria Souza',
      email: 'maria@example.com',
    };
    vi.mocked(api.users).mockResolvedValue([user, otherUser]);
    vi.mocked(api.removeUser).mockResolvedValue({
      message: 'Usuário removido com sucesso.',
    });
    mount(<UsersPage />);

    const selfRow = (await screen.findByText(user.name)).closest('tr')!;
    const selfRemove = within(selfRow).getByRole('button', {
      name: 'Remover',
    }) as HTMLButtonElement;
    expect(selfRemove.disabled).toBe(true);

    const otherRow = screen.getByText(otherUser.name).closest('tr')!;
    fireEvent.click(within(otherRow).getByRole('button', { name: 'Remover' }));
    expect(
      await screen.findByRole('dialog', { name: 'Remover usuário' }),
    ).toBeTruthy();
    expect(api.removeUser).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() => expect(api.removeUser).toHaveBeenCalledWith(otherUser.id));
  });
  it('contas cria uma conta vinculada ao titular', async () => {
    vi.mocked(api.createAccount).mockResolvedValue(account);
    mount(<AccountsPage />);
    await screen.findByText(user.name);
    fireEvent.click(screen.getByRole('button', { name: 'Criar conta' }));
    fireEvent.change(screen.getByLabelText('Titular'), {
      target: { value: user.id },
    });
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Criar conta',
      }),
    );
    await waitFor(() =>
      expect(api.createAccount).toHaveBeenCalledWith(
        user.id,
        expect.anything(),
      ),
    );
  });
  it.each([
    [
      'Depósito manual',
      'balance',
      'Valor do depósito (R$)',
      '12,50',
      { amount: 12.5 },
    ],
    [
      'Definir limite diário',
      'daily-limit',
      'Limite diário (R$)',
      '0',
      { dailyLimit: 0 },
    ],
  ] as const)(
    'contas confirma %s com número correto',
    async (label, action, field, value, body) => {
      vi.mocked(api.accountAction).mockResolvedValue(account);
      mount(<AccountsPage />);
      await menu(label);
      fill(field, value);
      expect(api.accountAction).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
      await waitFor(() =>
        expect(api.accountAction).toHaveBeenCalledWith(
          account.id,
          action,
          body,
        ),
      );
    },
  );
  it.each([
    ['Bloquear conta', 'block'],
    ['Ativar conta', 'activate'],
  ] as const)('contas pede confirmação para %s', async (label, action) => {
    vi.mocked(api.accountAction).mockResolvedValue(account);
    if (action === 'activate')
      vi.mocked(api.accounts).mockResolvedValue([
        { ...account, status: 'BLOCKED' },
      ]);
    mount(<AccountsPage />);
    await menu(label);
    expect(api.accountAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(api.accountAction).toHaveBeenCalledWith(
        account.id,
        action,
        undefined,
      ),
    );
  });
  it('contas confirma remoção', async () => {
    vi.mocked(api.removeAccount).mockResolvedValue({ message: 'Removida' });
    mount(<AccountsPage />);
    await menu('Remover conta');
    expect(api.removeAccount).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(api.removeAccount).toHaveBeenCalledWith(account.id),
    );
  });
  it.each([false, true])(
    'chaves cadastra chave (aleatória=%s)',
    async (random) => {
      vi.mocked(api.createKey).mockResolvedValue(key);
      mount(<KeysPage />);
      await selectAccount();
      fireEvent.click(screen.getByRole('button', { name: 'Adicionar chave' }));
      if (!random) fill('CPF, CNPJ, e-mail ou telefone internacional', key.key);
      fireEvent.click(
        screen.getByRole('button', {
          name: random ? 'Chave aleatória' : 'Cadastrar',
        }),
      );
      await waitFor(() =>
        expect(api.createKey).toHaveBeenCalledWith(
          account.id,
          random ? undefined : key.key,
        ),
      );
    },
  );
  it.each([
    ['Suspender', 'suspend'],
    ['Gerar novo valor aleatório', 'random'],
  ] as const)('chaves confirma %s', async (label, action) => {
    vi.mocked(api.keyAction).mockResolvedValue(key);
    mount(<KeysPage />);
    await selectAccount();
    await menu(label);
    expect(api.keyAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(api.keyAction).toHaveBeenCalledWith(
        account.id,
        key.id,
        action,
        action === 'suspend' ? { reason: undefined } : undefined,
      ),
    );
  });
  it('chaves confirma desbloqueio de chave suspensa', async () => {
    vi.mocked(api.keys).mockResolvedValue([{ ...key, status: 'SUSPENDED' }]);
    vi.mocked(api.keyAction).mockResolvedValue(key);
    mount(<KeysPage />);
    await selectAccount();
    await menu('Desbloquear');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(api.keyAction).toHaveBeenCalledWith(
        account.id,
        key.id,
        'unblock',
        undefined,
      ),
    );
  });
  it('chaves edita o valor', async () => {
    vi.mocked(api.keyAction).mockResolvedValue(key);
    mount(<KeysPage />);
    await selectAccount();
    await menu('Editar chave / conta');
    fill('Valor da chave', 'nova@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(api.keyAction).toHaveBeenCalledWith(account.id, key.id, '', {
        key: 'nova@example.com',
        newBankAccountId: undefined,
      }),
    );
  });
  it('chaves confirma remoção', async () => {
    vi.mocked(api.removeKey).mockResolvedValue({});
    mount(<KeysPage />);
    await selectAccount();
    await menu('Remover');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar' }));
    await waitFor(() =>
      expect(api.removeKey).toHaveBeenCalledWith(account.id, key.id),
    );
  });
  it.each([false, true])(
    'transferências só envia após confirmação (agendada=%s)',
    async (scheduled) => {
      vi.mocked(api.transfer).mockResolvedValue({ transaction });
      vi.mocked(api.schedule).mockResolvedValue({
        ...transaction,
        status: 'SCHEDULED',
      });
      mount(<TransfersPage />);
      fireEvent.click(screen.getByRole('button', { name: 'Enviar Pix' }));
      await selectAccount();
      fill('Chave Pix de destino', key.key);
      fill('Valor (R$)', '10,50');
      if (scheduled) fill('Agendar para (opcional)', '2099-12-31T12:00');
      fireEvent.click(
        screen.getByRole('button', { name: 'Revisar transferência' }),
      );
      await screen.findByRole('dialog', { name: 'Confirmar transferência' });
      expect(api.transfer).not.toHaveBeenCalled();
      expect(api.schedule).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar Pix' }));
      await waitFor(() =>
        expect(scheduled ? api.schedule : api.transfer).toHaveBeenCalledWith(
          account.id,
          expect.objectContaining({
            pixKey: key.key,
            amount: 10.5,
            idempotencyKey: expect.any(String),
          }),
        ),
      );
    },
  );
  it('transferências confirma cancelamento', async () => {
    vi.mocked(api.cancel).mockResolvedValue({});
    mount(<TransfersPage />);
    fireEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(api.cancel).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole('button', { name: 'Confirmar cancelamento' }),
    );
    await waitFor(() =>
      expect(api.cancel).toHaveBeenCalledWith(transaction.id),
    );
  });
  it('cobranças gera cobrança com conta e valor corretos', async () => {
    const charge = {
      ...transaction,
      type: 'PIX_CHARGE',
      status: 'PENDING',
      bankAccountId: account.id,
    };
    vi.mocked(api.charge).mockResolvedValue(charge);
    vi.mocked(api.chargeStatus).mockResolvedValue(charge);
    mount(<ChargesPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Nova cobrança' }));
    await selectAccount();
    fill('Valor (R$)', '25,50');
    fireEvent.click(screen.getByRole('button', { name: 'Gerar cobrança' }));
    await waitFor(() =>
      expect(api.charge).toHaveBeenCalledWith({
        bankAccountId: account.id,
        amount: 25.5,
        description: '',
      }),
    );
  });
  it.each(['USER', 'PERIOD'])('relatórios gera tipo %s', async (mode) => {
    vi.mocked(api.createReport).mockResolvedValue({
      report,
      transactions: [transaction],
    });
    mount(<ReportsPage />);
    const select = screen.getByRole('combobox', {
      name: 'Usuário do relatório',
    });
    await waitFor(() =>
      expect(within(select).getAllByRole('option').length).toBe(2),
    );
    fireEvent.change(select, { target: { value: user.id } });
    fireEvent.click(screen.getByRole('button', { name: 'Gerar relatório' }));
    if (mode === 'PERIOD') {
      fireEvent.change(screen.getByLabelText('Tipo de relatório'), {
        target: { value: 'PERIOD' },
      });
      fill('Data inicial', '2026-11-01');
      fill('Data final', '2026-11-24');
    }
    fireEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Gerar relatório',
      }),
    );
    await waitFor(() =>
      expect(api.createReport).toHaveBeenCalledWith(
        user.id,
        mode === 'PERIOD'
          ? { startDate: '2026-11-01', endDate: '2026-11-24' }
          : undefined,
      ),
    );
  });
  it('notificações filtra pela conta selecionada', async () => {
    mount(<NotificationsPage />);
    await selectAccount();
    await waitFor(() =>
      expect(api.notifications).toHaveBeenCalledWith(account.id),
    );
  });
  it('usuário padrão visualiza chaves, transferências, notificações e relatórios sem selecionar conta ou usuário', async () => {
    setToken(jwtForRole('USER'));

    mount(<KeysPage />);
    await waitFor(() => expect(api.keys).toHaveBeenCalledWith(account.id));
    expect(screen.queryByRole('combobox', { name: 'Conta bancária' })).toBeNull();
    cleanup();

    mount(<TransfersPage />);
    await waitFor(() =>
      expect(api.transactions).toHaveBeenCalledWith(account.id, '', ''),
    );
    expect(screen.queryByRole('combobox', { name: 'Conta bancária' })).toBeNull();
    cleanup();

    mount(<NotificationsPage />);
    await waitFor(() =>
      expect(api.notifications).toHaveBeenCalledWith(account.id),
    );
    expect(screen.queryByRole('combobox', { name: 'Conta bancária' })).toBeNull();
    cleanup();

    mount(<ReportsPage />);
    await waitFor(() => expect(api.reports).toHaveBeenCalledWith(user.id));
    expect(
      screen.queryByRole('combobox', { name: 'Usuário do relatório' }),
    ).toBeNull();
  });
  it('login leva à tela de cadastro e autentica novo usuário após registro', async () => {
    clearToken();
    vi.mocked(api.register).mockResolvedValue({
      accessToken: jwtForRole('USER'),
      user,
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    expect(await screen.findByRole('heading', { name: 'Entrar' })).toBeTruthy();
    fireEvent.click(screen.getByRole('link', { name: 'Cadastrar' }));

    expect(
      await screen.findByRole('heading', { name: 'Cadastrar' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Voltar para o login' })).toBeTruthy();

    fill('Nome completo', user.name);
    fill('CPF', user.cpf);
    fill('E-mail', user.email);
    fill('Telefone', user.phone);
    fill('Senha', '123');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));
    expect(
      await screen.findByText('A senha deve ter no mínimo 6 caracteres.'),
    ).toBeTruthy();
    expect(api.register).not.toHaveBeenCalled();

    const passwordInput = screen.getByLabelText('Senha', {
      exact: true,
    }) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar senha' }));
    expect(passwordInput.type).toBe('text');

    fill('Senha', 'Senha123');
    fireEvent.click(screen.getByRole('button', { name: 'Cadastrar' }));

    await waitFor(() =>
      expect(api.register).toHaveBeenCalledWith({
        name: user.name,
        cpf: user.cpf,
        email: user.email,
        phone: user.phone,
        password: 'Senha123',
      }),
    );
    expect(getToken()).toBe(jwtForRole('USER'));
    expect(
      await screen.findByRole('heading', { name: 'Início' }),
    ).toBeTruthy();
  });
  it('painel lateral exibe avatar com as iniciais e dados da conta conectada', async () => {
    setToken(jwtForRole('USER'));
    vi.mocked(api.me).mockResolvedValue({
      ...user,
      name: 'Maria Souza',
      email: 'maria@example.com',
    });
    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/contas']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const aside = screen.getByRole('complementary');
    expect(await within(aside).findByText('MS')).toBeTruthy();
    expect(within(aside).getByText('Maria Souza')).toBeTruthy();
    expect(within(aside).getByText('maria@example.com')).toBeTruthy();
  });
  it('clicar na foto de perfil abre a tela de edição e salva alterações do usuário', async () => {
    setToken(jwtForRole('USER'));
    const current = {
      ...user,
      name: 'Maria Souza',
      email: 'maria@example.com',
      phone: '11999999999',
    };
    const updated = {
      ...current,
      name: 'Maria Silva',
      email: 'maria.silva@example.com',
      phone: '11988887777',
    };
    vi.mocked(api.me).mockResolvedValue(current);
    vi.mocked(api.updateUser).mockResolvedValue(updated);

    render(
      <QueryClientProvider client={client}>
        <MemoryRouter initialEntries={['/contas']}>
          <App />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const aside = screen.getByRole('complementary');
    fireEvent.click(await within(aside).findByRole('link', { name: /Maria Souza/ }));

    expect(
      await screen.findByRole('heading', { name: 'Meu perfil' }),
    ).toBeTruthy();
    await waitFor(() =>
      expect(
        (screen.getByLabelText('Nome completo', { exact: true }) as HTMLInputElement)
          .value,
      ).toBe('Maria Souza'),
    );

    fill('Nome completo', 'Maria Silva');
    fill('E-mail', 'maria.silva@example.com');
    fill('Telefone', '(11) 98888-7777');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() =>
      expect(api.updateUser).toHaveBeenCalledWith(current.id, {
        name: 'Maria Silva',
        email: 'maria.silva@example.com',
        phone: '11988887777',
      }),
    );
  });
  it('transferências identifica Pix Copia e Cola automaticamente com conta de destino e valor, e aceita centavos no Pix normal', async () => {
    vi.mocked(api.transfer).mockResolvedValue({ transaction });
    const brCode = buildSampleBrCode({
      pixKey: key.key,
      merchantName: 'MARIA SOUZA',
      amount: '42.75',
      description: 'Cobrança café',
    });

    mount(<TransfersPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Enviar Pix' }));
    await selectAccount();

    fill('Chave Pix de destino', brCode);

    const status = await screen.findByRole('status');
    expect(within(status).getByText('Cobrança Pix identificada')).toBeTruthy();
    expect(within(status).getByText('MARIA SOUZA')).toBeTruthy();
    expect(within(status).getByText(key.key)).toBeTruthy();
    expect(within(status).getByText(/42,75/)).toBeTruthy();
    expect(
      (screen.getByLabelText('Valor (R$)', { exact: true }) as HTMLInputElement)
        .value,
    ).toBe('42,75');

    fireEvent.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    );
    await screen.findByRole('dialog', { name: 'Confirmar transferência' });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Pix' }));

    await waitFor(() =>
      expect(api.transfer).toHaveBeenCalledWith(
        account.id,
        expect.objectContaining({
          pixKey: key.key,
          pixCode: brCode,
          amount: 42.75,
          description: 'Cobrança café',
        }),
      ),
    );

    fireEvent.click(screen.getByRole('button', { name: 'Nova transferência' }));
    fill('Chave Pix de destino', key.key);
    fill('Valor (R$)', ',75');
    fireEvent.click(
      screen.getByRole('button', { name: 'Revisar transferência' }),
    );
    await screen.findByRole('dialog', { name: 'Confirmar transferência' });
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar Pix' }));

    await waitFor(() =>
      expect(api.transfer).toHaveBeenLastCalledWith(
        account.id,
        expect.objectContaining({
          pixKey: key.key,
          amount: 0.75,
        }),
      ),
    );
  });
  it('modal de detalhes da transação exibe nome e CPF mascarado de origem e destino e data de pagamento', async () => {
    vi.mocked(api.transactions).mockResolvedValue([
      {
        ...transaction,
        type: 'PIX_CHARGE',
        status: 'PAID',
        paidAt: '2026-11-24T13:30:00Z',
        senderName: 'Joao Luis',
        senderCpfMasked: '***.533.447-**',
        receiverName: 'Maria Souza',
        receiverCpfMasked: '***.995.350-**',
      },
    ]);
    mount(<TransfersPage />);
    fireEvent.click(
      await screen.findByRole('button', { name: transaction.description! }),
    );

    const dialog = await screen.findByRole('dialog', {
      name: 'Detalhes da transação',
    });
    expect(within(dialog).getByText('Joao Luis')).toBeTruthy();
    expect(within(dialog).getByText('CPF ***.533.447-**')).toBeTruthy();
    expect(within(dialog).getByText('Maria Souza')).toBeTruthy();
    expect(within(dialog).getByText('CPF ***.995.350-**')).toBeTruthy();
    expect(within(dialog).getByText('Pago em')).toBeTruthy();
  });
  it('transferências permite ajustar o limite diário da conta pelo botão na página', async () => {
    setToken(jwtForRole('USER'));
    vi.mocked(api.accountAction).mockResolvedValue({
      ...account,
      dailyLimit: '250.50',
    });

    mount(<TransfersPage />);
    const limitBtn = screen.getByRole('button', {
      name: 'Ajustar limite',
    }) as HTMLButtonElement;
    await waitFor(() => expect(limitBtn.disabled).toBe(false));
    fireEvent.click(limitBtn);

    expect(
      await screen.findByRole('dialog', { name: 'Ajustar limite diário' }),
    ).toBeTruthy();
    fill('Limite diário (R$)', '250,50');
    fireEvent.click(screen.getByRole('button', { name: 'Salvar limite' }));

    await waitFor(() =>
      expect(api.accountAction).toHaveBeenCalledWith(
        account.id,
        'daily-limit',
        { dailyLimit: 250.5 },
      ),
    );
  });
});
