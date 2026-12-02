import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { and, eq, or } from 'drizzle-orm';
import * as schema from './schema';
import { hashPassword } from '../auth/password.util';
import { buildPixBrCode } from '../pix/pix.service';
import 'dotenv/config';

const pool = new Pool({
  connectionString: process.env.DB_URL,
});

const db = drizzle(pool, { schema });

const DAY_MS = 24 * 60 * 60 * 1000;

type SeedUser = {
  name: string;
  cpf: string;
  email: string;
  phone: string;
  password: string;
  role: 'ADMIN' | 'USER';
  balance?: string; // sem saldo = sem conta bancária
  keys?: { key: string; type: 'EMAIL' | 'PHONE' }[];
};

// CPFs válidos (dígitos verificadores conferidos); nenhum é usado nos testes.
const SEED_USERS: SeedUser[] = [
  {
    name: 'Usuário Teste',
    cpf: '39053344705',
    email: 'teste@exemplo.com',
    phone: '11999999999',
    password: 'Teste@123',
    role: 'ADMIN',
    balance: '1000.00',
    keys: [{ key: 'teste@exemplo.com', type: 'EMAIL' }],
  },
  {
    name: 'Maria Souza',
    cpf: '16899535009',
    email: 'maria@exemplo.com',
    phone: '11988887777',
    password: 'Maria@123',
    role: 'USER',
    balance: '500.00',
    keys: [
      { key: 'maria@exemplo.com', type: 'EMAIL' },
      { key: '+5511988887777', type: 'PHONE' },
    ],
  },
  {
    // conta exclusiva da cena de fraude: não crie transações para ela
    name: 'Lucas Demonstração',
    cpf: '93541134780',
    email: 'lucas.fraude@exemplo.com',
    phone: '11977776666',
    password: 'Lucas@123',
    role: 'USER',
    balance: '100.00',
  },
  {
    name: 'Carlos Lima',
    cpf: '11122233396',
    email: 'carlos@exemplo.com',
    phone: '11966665555',
    password: 'Carlos@123',
    role: 'USER',
  },
];

async function ensureUser(u: SeedUser) {
  const [found] = await db
    .select()
    .from(schema.users)
    .where(or(eq(schema.users.cpf, u.cpf), eq(schema.users.email, u.email)));
  if (found) return found;
  const [created] = await db
    .insert(schema.users)
    .values({
      name: u.name,
      cpf: u.cpf,
      email: u.email,
      phone: u.phone,
      passwordHash: hashPassword(u.password),
      role: u.role,
    })
    .returning();
  console.log(`User created: ${created.name}`);
  return created;
}

async function ensureAccount(userId: string, balance: string) {
  const [found] = await db
    .select()
    .from(schema.bankAccounts)
    .where(eq(schema.bankAccounts.userId, userId));
  if (found) return found;
  const [created] = await db
    .insert(schema.bankAccounts)
    .values({ userId, balance, status: 'ACTIVE' })
    .returning();
  console.log(`Bank account created with balance ${balance}`);
  return created;
}

async function ensureKey(
  bankAccountId: string,
  key: string,
  type: 'EMAIL' | 'PHONE',
) {
  const [found] = await db
    .select()
    .from(schema.pixKeys)
    .where(eq(schema.pixKeys.key, key));
  if (found) return found;
  const [created] = await db
    .insert(schema.pixKeys)
    .values({ bankAccountId, key, type })
    .returning();
  console.log(`Pix key created: ${key}`);
  return created;
}

async function main() {
  console.log('Seeding database...');

  try {
    const accounts: Record<string, typeof schema.bankAccounts.$inferSelect> =
      {};
    const keys: Record<string, typeof schema.pixKeys.$inferSelect> = {};

    for (const u of SEED_USERS) {
      const user = await ensureUser(u);
      if (!u.balance) continue;
      const account = await ensureAccount(user.id, u.balance);
      accounts[u.email] = account;
      for (const k of u.keys ?? []) {
        keys[k.key] = await ensureKey(account.id, k.key, k.type);
      }
    }

    const admin = accounts['teste@exemplo.com'];
    const maria = accounts['maria@exemplo.com'];

    // Histórico antigo (fora das janelas de fraude); o idempotencyKey evita duplicar.
    const history = [
      {
        idempotencyKey: 'seed-transfer-1',
        senderAccountId: admin.id,
        receiverAccountId: maria.id,
        pixKeyId: keys['maria@exemplo.com'].id,
        amount: '150.00',
        description: 'Almoço de domingo',
        daysAgo: 3,
      },
      {
        idempotencyKey: 'seed-transfer-2',
        senderAccountId: maria.id,
        receiverAccountId: admin.id,
        pixKeyId: keys['teste@exemplo.com'].id,
        amount: '60.00',
        description: 'Divisão do Uber',
        daysAgo: 2,
      },
    ];
    for (const { daysAgo, ...h } of history) {
      await db
        .insert(schema.pixTransactions)
        .values({
          ...h,
          status: 'COMPLETED',
          type: 'TRANSFER',
          createdAt: new Date(Date.now() - daysAgo * DAY_MS),
        })
        .onConflictDoNothing();
    }

    const chargeDescription = 'Cobrança de demonstração';
    const [charge] = await db
      .select()
      .from(schema.pixTransactions)
      .where(
        and(
          eq(schema.pixTransactions.bankAccountId, maria.id),
          eq(schema.pixTransactions.type, 'PIX_CHARGE'),
          eq(schema.pixTransactions.description, chargeDescription),
        ),
      );
    if (!charge) {
      await db.insert(schema.pixTransactions).values({
        bankAccountId: maria.id,
        receiverAccountId: maria.id,
        pixKeyId: keys['maria@exemplo.com'].id,
        amount: '80.00',
        description: chargeDescription,
        pixCode: buildPixBrCode({
          pixKey: 'maria@exemplo.com',
          merchantName: 'Maria Souza',
          amount: 80,
          txId: 'PIXSEEDDEMO',
          description: chargeDescription,
        }),
        status: 'PENDING',
        type: 'PIX_CHARGE',
      });
    }

    console.log('Seeding completed!');
  } catch (error) {
    console.error('Error during seeding:', error);
    process.exitCode = 1; // faz o container do seed falhar e a API não subir sem dados
  } finally {
    await pool.end();
  }
}

void main();
