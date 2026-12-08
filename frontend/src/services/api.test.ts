import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, request, ApiError, getUserRole, isAdmin } from './api';
afterEach(() => vi.unstubAllGlobals());
describe('cliente HTTP da API Pix', () => {
  it('não envia IDs inválidos para consultas de cobrança e relatório', async () => {
    const fetcher = vi.fn();
    vi.stubGlobal('fetch', fetcher);
    await expect(api.chargeStatus('qualquer texto')).rejects.toMatchObject({
      status: 400,
    });
    await expect(api.report('../users')).rejects.toMatchObject({ status: 400 });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it('traduz falhas internas e tolera mensagens de erro malformadas', async () => {
    for (const message of [
      'Internal server error',
      { unexpected: true },
      [null, 5],
    ]) {
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValue(
            new Response(JSON.stringify({ message }), { status: 500 }),
          ),
      );
      await expect(request('/bank-accounts')).rejects.toMatchObject({
        status: 500,
        messages: [
          'Não foi possível concluir a operação no servidor. Confira a API e a configuração do banco de dados.',
        ],
      });
    }
  });
  it('apresenta uma mensagem clara quando o prazo de resposta termina', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValue(new DOMException('timeout', 'TimeoutError')),
    );
    await expect(request('/users')).rejects.toMatchObject({
      status: 0,
      messages: ['A API demorou para responder. Tente novamente em instantes.'],
    });
  });
  it('preserva as mensagens de validação do NestJS', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({ message: ['CPF inválido', 'Nome obrigatório'] }),
            { status: 400 },
          ),
        ),
    );
    await expect(request('/users')).rejects.toMatchObject({
      status: 400,
      messages: ['CPF inválido', 'Nome obrigatório'],
    });
  });
  it('trata indisponibilidade e respostas que não são JSON', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(request('/users')).rejects.toBeInstanceOf(ApiError);
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(new Response('<html>Erro</html>', { status: 502 })),
    );
    await expect(request('/users')).rejects.toMatchObject({ status: 502 });
  });
  it('envia filtros apenas para a rota da conta, com o dia inteiro de Brasília', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('[]'));
    vi.stubGlobal('fetch', fetcher);
    await api.transactions('conta', '2026-11-01', '2026-11-02');
    const url = new URL(fetcher.mock.calls[0][0], 'http://localhost');
    expect(url.pathname).toBe('/api/v1/pix/transactions/account/conta');
    expect(url.searchParams.get('startDate')).toBe('2026-11-01T03:00:00.000Z');
    expect(url.searchParams.get('endDate')).toBe('2026-11-03T02:59:59.999Z');
  });
  it('preserva a chave de idempotência ao enviar uma transferência', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetcher);
    const body = {
      pixKey: 'destino@email.com',
      amount: 10,
      idempotencyKey: 'mesma-chave',
    };
    await api.transfer('conta', body);
    expect(fetcher.mock.calls[0][0]).toBe(
      '/api/v1/pix/transactions/conta/transfer',
    );
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(body);
  });
  it('identifica o cargo do usuário a partir do token JWT', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    const jwt = (role: string) =>
      `header.${btoa(JSON.stringify({ sub: '1', role })).replace(/=/g, '')}.sig`;

    expect(getUserRole()).toBeNull();
    expect(isAdmin()).toBe(false);

    store.set('pix_token', 'token-invalido');
    expect(getUserRole()).toBeNull();
    expect(isAdmin()).toBe(false);

    store.set('pix_token', jwt('USER'));
    expect(getUserRole()).toBe('USER');
    expect(isAdmin()).toBe(false);

    store.set('pix_token', jwt('ADMIN'));
    expect(getUserRole()).toBe('ADMIN');
    expect(isAdmin()).toBe(true);
  });
  it('envia o cadastro de novo usuário para /auth/register', async () => {
    const fetcher = vi
      .fn()
      .mockResolvedValue(new Response(JSON.stringify({ accessToken: 'tk' })));
    vi.stubGlobal('fetch', fetcher);
    const body = {
      name: 'Maria Souza',
      cpf: '52998224725',
      email: 'maria@exemplo.com',
      phone: '11999999999',
      password: 'Senha123',
    };
    await api.register(body);
    expect(fetcher.mock.calls[0][0]).toBe('/api/v1/auth/register');
    expect(fetcher.mock.calls[0][1].method).toBe('POST');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(body);
  });
  it('envia requisição DELETE ao remover usuário', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetcher);
    await api.removeUser('usuario-1');
    expect(fetcher.mock.calls[0][0]).toBe('/api/v1/users/usuario-1');
    expect(fetcher.mock.calls[0][1].method).toBe('DELETE');
  });
  it('envia requisição PATCH ao atualizar usuário', async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetcher);
    const body = {
      name: 'Maria Editada',
      email: 'maria.nova@exemplo.com',
      phone: '11988887777',
    };
    await api.updateUser('usuario-1', body);
    expect(fetcher.mock.calls[0][0]).toBe('/api/v1/users/usuario-1');
    expect(fetcher.mock.calls[0][1].method).toBe('PATCH');
    expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(body);
  });
});
