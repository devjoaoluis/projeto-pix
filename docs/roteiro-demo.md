# Roteiro de demonstração

## Antes de começar
- Docker Desktop **ligado** (leva ~1 min para ficar pronto).
- Portas livres: 8080 (painel), 3000 (API), 3001 (Grafana), 9090 (Prometheus), 5433 (banco).
- Primeira vez: `cp .env.example .env`. O build inicial leva alguns minutos; ensaie antes.
- **Faça a demonstração em até 24 h depois de subir.** As chaves criadas pelo seed contam como "recém-criadas" por 24 h na análise de risco; isso não atrapalha, mas depois disso a regra de chave nova (+20) deixaria de pontuar nas chaves do seed.

## Subir e desligar
```bash
docker compose up -d --build     # banco, seed, API, painel, Prometheus, Grafana
docker compose down -v           # desliga e apaga os dados da demonstração
```

**Ensaiar de novo:** o bloqueio por fraude é **irreversível**. Para voltar ao estado inicial:
```bash
docker compose down -v && docker compose up -d --build
```

## Endereços
| O quê | URL |
|---|---|
| Painel web | http://localhost:8080 |
| API | http://localhost:3000/api/v1 |
| Saúde da API | http://localhost:3000/health |
| Métricas | http://localhost:3000/metrics |
| Grafana (admin/admin) | http://localhost:3001 |
| Prometheus | http://localhost:9090 |

## Dados criados pelo seed
| Pessoa | Login | Senha | Conta | Chaves |
|---|---|---|---|---|
| Usuário Teste (ADMIN) | `teste@exemplo.com` | `Teste@123` | R$ 1.000,00 | e-mail |
| Maria Souza | `maria@exemplo.com` | `Maria@123` | R$ 500,00 | e-mail e telefone |
| Lucas Demonstração | `lucas.fraude@exemplo.com` | `Lucas@123` | R$ 100,00 (só para a cena de fraude) | nenhuma |
| Carlos Lima | `carlos@exemplo.com` | `Carlos@123` | **sem conta** (criada ao vivo) | nenhuma |

Também há 2 transferências antigas entre o admin e a Maria (3 e 2 dias atrás) e 1 cobrança pendente da Maria, para extrato, relatórios e dashboard não ficarem vazios.

## Roteiro (≈ 5 min)
1. **Entrar** como ADMIN (`teste@exemplo.com` / `Teste@123`). Mostrar o painel com dados.
2. **Contas**: criar a conta do **Carlos Lima** ao vivo.
3. **Chaves Pix**: gerar uma chave aleatória para a conta do Carlos e usar **"Transferir para esta chave"**.
4. **Transferência**: enviar da conta do admin para a chave do Carlos, revisar e confirmar; abrir o comprovante.
5. **Cobrança**: gerar cobrança, mostrar o QR Code e usar **"Simular pagamento"**. O saldo da conta recebedora sobe e aparece o aviso "Pagamento simulado: R$ X creditado na conta de ...". Simular de novo não credita duas vezes.
6. **Notificações** e **Relatórios**: mostrar o aviso da transferência e gerar o relatório do usuário.
7. **Fraude (último, é irreversível)**: página **Demonstração** → botão **"Simular movimentação suspeita"** na conta do **Lucas**. Ele faz 5 transferências reais:
   - 5 envios em 30 min: +30
   - valor 10× a média: +20
   - chave recém-criada: +20
   - total **70 ≥ 70** → conta bloqueada.
8. **Análise de risco**: abrir a análise e mostrar os motivos e o bloqueio.
9. (Opcional) **Observabilidade**: Grafana (pasta "Projeto Pix", dashboard "Projeto Pix API - Observabilidade") e `/health`.

## Se algo falhar (plano B)
- **Tenha um vídeo gravado da demonstração completa** pronto para abrir.
- Painel não abre: use `pix-api.http` (REST Client) contra `http://localhost:3000/api/v1`.
- Docker não sobe: mostre os Code Slides (projeto "Projeto PIX - Entregas 1 a 3") e o CI verde no GitHub.
- Porta ocupada: troque a porta no `.env` (`FRONTEND_PORT`, `API_PORT`...) e suba de novo.

## Observações
- Usuário comum entra no painel, mas as listagens gerais (usuários, contas, transações) são só do ADMIN.
- "Simular pagamento" só funciona porque o `.env.example` liga `ALLOW_PAYMENT_SIMULATION`; em produção deve ficar desligado.
