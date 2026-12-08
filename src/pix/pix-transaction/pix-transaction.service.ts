import {
  Inject,
  Injectable,
  BadRequestException,
  NotFoundException,
  ConflictException,
  HttpException,
  Logger,
} from '@nestjs/common';
import { ReceivePixDto } from './dto/receive-pix.dto';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, sql, or, and, gte, lte, inArray, SQL, desc } from 'drizzle-orm';
import { TransferPixDto } from './dto/transfer-pix.dto';
import { FilterPixTransactionsDto } from './dto/filter-pix-transactions.dto';
import {
  PaginationQueryDto,
  resolvePagination,
} from '../../common/dto/pagination-query.dto';
import { bankAccounts, pixKeys, pixTransactions, users } from '../../db/schema';
import { NotificationService } from '../../notification/notification.service';
import { FraudDetectionService } from '../fraud/fraud-detection.service';
import {
  HistoryResponse,
  HistoryTransaction,
  TransactionDirection,
} from './dto/history-response.dto';
import { Cron, CronExpression } from '@nestjs/schedule';
import { SchedulePixDto } from './dto/schedule-pix.dto';
import { parsePixBrCode } from '../pix-brcode.util';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function maskPartialCpf(cpf?: string | null): string | null {
  const digits = (cpf ?? '').replace(/\D/g, '');
  if (digits.length !== 11) return null;
  return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`;
}

@Injectable()
export class PixTransactionService {
  constructor(
    @Inject('DRIZZLE')
    private readonly db: NodePgDatabase<Record<string, never>>,
    private readonly notificationService: NotificationService,
    private readonly fraudDetection: FraudDetectionService,
  ) {}

  async findAll(pagination?: PaginationQueryDto) {
    const { limit, offset } = resolvePagination(pagination);
    const rows = await this.db
      .select()
      .from(pixTransactions)
      .orderBy(desc(pixTransactions.createdAt))
      .limit(limit)
      .offset(offset);
    return this.enrichWithParties(rows);
  }

  async getTransactionsByAccountAndDate(
    bankAccountId: string,
    filterDto: FilterPixTransactionsDto,
  ) {
    if (filterDto.startDate && filterDto.endDate) {
      if (new Date(filterDto.endDate) < new Date(filterDto.startDate)) {
        throw new BadRequestException(
          'endDate não pode ser menor que startDate',
        );
      }
    }

    const conditions: (SQL<unknown> | undefined)[] = [];

    conditions.push(
      or(
        eq(pixTransactions.bankAccountId, bankAccountId),
        eq(pixTransactions.senderAccountId, bankAccountId),
        eq(pixTransactions.receiverAccountId, bankAccountId),
      ),
    );

    if (filterDto.startDate) {
      conditions.push(
        gte(pixTransactions.createdAt, new Date(filterDto.startDate)),
      );
    }

    if (filterDto.endDate) {
      conditions.push(
        lte(pixTransactions.createdAt, new Date(filterDto.endDate)),
      );
    }

    const { limit, offset } = resolvePagination(filterDto);
    const rows = await this.db
      .select()
      .from(pixTransactions)
      .where(and(...conditions))
      .orderBy(pixTransactions.createdAt)
      .limit(limit)
      .offset(offset);
    return this.enrichWithParties(rows);
  }

  private async enrichWithParties<
    T extends {
      senderAccountId?: string | null;
      receiverAccountId?: string | null;
    },
  >(rows: T[]) {
    if (rows.length === 0) return rows;

    const accountIds = [
      ...new Set(
        rows.flatMap((tx) =>
          [tx.senderAccountId, tx.receiverAccountId].filter((id): id is string =>
            Boolean(id),
          ),
        ),
      ),
    ];

    if (accountIds.length === 0) return rows;

    const owners = await this.db
      .select({
        accountId: bankAccounts.id,
        name: users.name,
        cpf: users.cpf,
      })
      .from(bankAccounts)
      .innerJoin(users, eq(users.id, bankAccounts.userId))
      .where(inArray(bankAccounts.id, accountIds));

    const byAccount = new Map(
      owners.map((o) => [
        o.accountId,
        { name: o.name, cpfMasked: maskPartialCpf(o.cpf) },
      ]),
    );

    return rows.map((tx) => {
      const sender = tx.senderAccountId
        ? byAccount.get(tx.senderAccountId)
        : undefined;
      const receiver = tx.receiverAccountId
        ? byAccount.get(tx.receiverAccountId)
        : undefined;
      return {
        ...tx,
        senderName: sender?.name ?? null,
        senderCpfMasked: sender?.cpfMasked ?? null,
        receiverName: receiver?.name ?? null,
        receiverCpfMasked: receiver?.cpfMasked ?? null,
      };
    });
  }

  /**
   * Histórico de transações de uma conta.
   * Retorna todas as operações PIX que passaram pela conta (enviadas,
   * recebidas e cobranças), com o `direction` calculado em relação à
   * conta que está consultando.
   */
  async getHistory(
    bankAccountId: string,
    filterDto: FilterPixTransactionsDto,
  ): Promise<HistoryResponse> {
    if (filterDto.startDate && filterDto.endDate) {
      if (new Date(filterDto.endDate) < new Date(filterDto.startDate)) {
        throw new BadRequestException('endDate não pode ser menor que startDate');
      }
    }

    const [account] = await this.db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.id, bankAccountId));

    if (!account) {
      throw new NotFoundException('Conta bancária não encontrada');
    }

    const conditions: (SQL<unknown> | undefined)[] = [];

    conditions.push(
      or(
        eq(pixTransactions.bankAccountId, bankAccountId),
        eq(pixTransactions.senderAccountId, bankAccountId),
        eq(pixTransactions.receiverAccountId, bankAccountId),
      ),
    );

    if (filterDto.startDate) {
      conditions.push(gte(pixTransactions.createdAt, new Date(filterDto.startDate)));
    }

    if (filterDto.endDate) {
      conditions.push(lte(pixTransactions.createdAt, new Date(filterDto.endDate)));
    }

    const { limit, offset } = resolvePagination(filterDto);
    const rows = await this.db
      .select()
      .from(pixTransactions)
      .where(and(...conditions))
      .orderBy(desc(pixTransactions.createdAt))
      .limit(limit)
      .offset(offset);

    const transactions: HistoryTransaction[] = rows.map((tx) => {
      const direction = this.resolveDirection(tx, bankAccountId);
      const counterpartAccountId = this.resolveCounterpart(tx, bankAccountId);

      return {
        id: tx.id,
        type: tx.type,
        status: tx.status,
        amount: tx.amount,
        description: tx.description ?? null,
        direction,
        counterpartAccountId,
        senderAccountId: tx.senderAccountId ?? null,
        receiverAccountId: tx.receiverAccountId ?? null,
        bankAccountId: tx.bankAccountId ?? null,
        createdAt: tx.createdAt,
      };
    });

    return {
      bankAccountId,
      currentBalance: account.balance,
      count: transactions.length,
      limit,
      offset,
      transactions,
    };
  }

  private resolveDirection(
    tx: {
      senderAccountId?: string | null;
      receiverAccountId?: string | null;
      bankAccountId?: string | null;
      type: string;
    },
    queriedAccountId: string,
  ): TransactionDirection {
    if (tx.senderAccountId === queriedAccountId) return 'SENT';
    if (tx.receiverAccountId === queriedAccountId) return 'RECEIVED';
    if (tx.bankAccountId === queriedAccountId && tx.type === 'PIX_CHARGE') {
      return 'CHARGE';
    }
    return 'UNKNOWN';
  }

  private resolveCounterpart(
    tx: {
      senderAccountId?: string | null;
      receiverAccountId?: string | null;
    },
    queriedAccountId: string,
  ): string | null {
    if (tx.senderAccountId === queriedAccountId) {
      return tx.receiverAccountId ?? null;
    }
    if (tx.receiverAccountId === queriedAccountId) {
      return tx.senderAccountId ?? null;
    }
    return null;
  }

  // scheduledTransactionId: executa um agendamento existente em vez de criar uma transação nova.
  async transfer(senderAccountId: string, dto: TransferPixDto, scheduledTransactionId?: string) {
    const rawBrCode =
      dto.pixCode?.trim() ||
      (dto.pixKey?.trim().startsWith('000201') ? dto.pixKey.trim() : '');

    let senderAccount: typeof bankAccounts.$inferSelect;
    let receiverAccount: typeof bankAccounts.$inferSelect;
    let receiverPixKeyId: string | null = null;
    let paymentAmount: number;
    let chargeToSettle: typeof pixTransactions.$inferSelect | undefined;
    let fallbackDescription: string | undefined;

    if (!rawBrCode) {
      if (!dto.pixKey?.trim() || dto.amount === undefined) {
        throw new BadRequestException('Informe a chave Pix e o valor da transferência');
      }
      paymentAmount = dto.amount;
      senderAccount = await this.getSenderAccount(senderAccountId, paymentAmount);
      const receiverPixKey = await this.resolvePixKey(dto.pixKey);
      receiverPixKeyId = receiverPixKey.id;
      receiverAccount = await this.getReceiverAccount(receiverPixKey.bankAccountId);
    } else {
      const parsedCode = parsePixBrCode(rawBrCode);
      if (!parsedCode) {
        throw new BadRequestException('Código Pix Copia e Cola inválido');
      }
      fallbackDescription = parsedCode.description ?? undefined;

      const [charge] = await this.db
        .select()
        .from(pixTransactions)
        .where(
          and(
            eq(pixTransactions.pixCode, rawBrCode),
            eq(pixTransactions.type, 'PIX_CHARGE'),
          ),
        );

      if (charge) {
        if (charge.status === 'PAID') {
          throw new ConflictException('Esta cobrança Pix já foi paga');
        }
        if (charge.status !== 'PENDING') {
          throw new BadRequestException(
            `Cobrança com status '${charge.status}' não pode ser paga`,
          );
        }
        paymentAmount = Number(charge.amount);
        if (
          dto.amount !== undefined &&
          Math.round(dto.amount * 100) !== Math.round(paymentAmount * 100)
        ) {
          throw new BadRequestException(
            'O valor informado diverge do valor da cobrança Pix',
          );
        }
        const targetAccountId = charge.receiverAccountId ?? charge.bankAccountId;
        if (!targetAccountId) {
          throw new BadRequestException(
            'Cobrança Pix sem conta bancária recebedora vinculada',
          );
        }
        receiverAccount = await this.getReceiverAccount(targetAccountId);
        receiverPixKeyId = charge.pixKeyId ?? null;
        chargeToSettle = charge;
        fallbackDescription = charge.description ?? fallbackDescription;
      } else {
        const resolvedAmount = parsedCode.amount
          ? Number(parsedCode.amount)
          : dto.amount;
        if (!resolvedAmount || !Number.isFinite(resolvedAmount) || resolvedAmount <= 0) {
          throw new BadRequestException('Informe um valor positivo para o pagamento');
        }
        if (
          parsedCode.amount &&
          dto.amount !== undefined &&
          Math.round(dto.amount * 100) !== Math.round(Number(parsedCode.amount) * 100)
        ) {
          throw new BadRequestException(
            'O valor informado diverge do valor do código Pix',
          );
        }
        paymentAmount = resolvedAmount;

        const [foundKey] = await this.db
          .select()
          .from(pixKeys)
          .where(eq(pixKeys.key, parsedCode.pixKey));

        if (foundKey) {
          receiverPixKeyId = foundKey.id;
          receiverAccount = await this.getReceiverAccount(foundKey.bankAccountId);
        } else if (UUID_REGEX.test(parsedCode.pixKey)) {
          receiverAccount = await this.getReceiverAccount(parsedCode.pixKey);
        } else {
          throw new NotFoundException(`Chave PIX '${parsedCode.pixKey}' não encontrada`);
        }
      }

      senderAccount = await this.getSenderAccount(senderAccountId, paymentAmount);
    }

    if (senderAccount.id === receiverAccount.id) {
      throw new BadRequestException('Não é possível transferir para si mesmo');
    }

    if (dto.idempotencyKey) {
      await this.checkIdempotency(dto.idempotencyKey);
    }

    const description = dto.description ?? fallbackDescription;

    const transaction = await this.db.transaction(async (tx) => {
      // Débito condicional: o saldo conferido em getSenderAccount pode ter mudado até aqui.
      const debited = await tx.update(bankAccounts)
        .set({ balance: sql`balance - ${paymentAmount}` })
        .where(and(
          eq(bankAccounts.id, senderAccount.id),
          sql`${bankAccounts.balance} >= ${paymentAmount}`,
        ))
        .returning({ id: bankAccounts.id });

      if (debited.length === 0) {
        throw new BadRequestException('Saldo insuficiente');
      }

      await tx
        .update(bankAccounts)
        .set({ balance: sql`balance + ${paymentAmount}` })
        .where(eq(bankAccounts.id, receiverAccount.id));

      if (chargeToSettle) {
        const [paidCharge] = await tx
          .update(pixTransactions)
          .set({
            status: 'PAID',
            senderAccountId: senderAccount.id,
            receiverAccountId: receiverAccount.id,
            paidAt: new Date(),
            ...(dto.idempotencyKey
              ? { idempotencyKey: dto.idempotencyKey }
              : {}),
            ...(dto.description ? { description: dto.description } : {}),
            ...(dto.latitude != null ? { latitude: dto.latitude } : {}),
            ...(dto.longitude != null ? { longitude: dto.longitude } : {}),
          })
          .where(
            and(
              eq(pixTransactions.id, chargeToSettle.id),
              eq(pixTransactions.status, 'PENDING'),
            ),
          )
          .returning();

        if (!paidCharge) {
          throw new ConflictException('Esta cobrança Pix já foi paga');
        }

        return paidCharge;
      }

      if (scheduledTransactionId) {
        // Só executa se ainda estiver SCHEDULED: impede execução dupla e desfaz o débito se perder a corrida.
        const [executed] = await tx.update(pixTransactions)
          // createdAt passa a ser o momento da execução: extrato, relatórios e limite diário contam por ele.
          .set({ status: 'COMPLETED', receiverAccountId: receiverAccount.id, createdAt: new Date() })
          .where(and(
            eq(pixTransactions.id, scheduledTransactionId),
            eq(pixTransactions.status, 'SCHEDULED'),
          ))
          .returning();

        if (!executed) {
          throw new ConflictException('Agendamento já executado ou cancelado');
        }

        return executed;
      }

      const inserted = await this.addToHistory(tx, {
        senderAccountId: senderAccount.id,
        receiverAccountId: receiverAccount.id,
        pixKeyId: receiverPixKeyId,
        amount: paymentAmount.toString(),
        description,
        status: 'COMPLETED',
        type: 'TRANSFER',
        idempotencyKey: dto.idempotencyKey,
        latitude: dto.latitude,
        longitude: dto.longitude,
      });

      return inserted;
    });

    const senderNotification = await this.notificationService.notify(
      senderAccount.id,
      transaction.id,
      'TRANSFER',
      paymentAmount,
      description,
    );

    const receiverNotification = await this.notificationService.notify(
      receiverAccount.id,
      transaction.id,
      'RECEIVE',
      paymentAmount,
      description,
    );

    let fraudEvaluation: Awaited<
      ReturnType<FraudDetectionService['evaluateTransfer']>
    > | null = null;
    try {
      fraudEvaluation = await this.fraudDetection.evaluateTransfer(transaction);
    } catch {
      // silencioso — o FraudDetectionService já loga internamente
    }

    return {
      transaction,
      notifications: {
        sender: senderNotification,
        receiver: receiverNotification,
      },
      fraudEvaluation,
    };
  }

  async cancel(transactionId: string) {
    const [transaction] = await this.db
      .select()
      .from(pixTransactions)
      .where(eq(pixTransactions.id, transactionId));

    if (!transaction) {
      throw new NotFoundException('Transação não encontrada');
    }

    if (transaction.status === 'CANCELED') {
      throw new BadRequestException('Esta transação já está cancelada');
    }

    if (transaction.status === 'FAILED') {
      throw new BadRequestException('Transação que falhou não pode ser cancelada');
    }

    const result = await this.db.transaction(async (tx) => {
      // O filtro por status impede dois cancelamentos simultâneos de estornarem em dobro
      const [canceledTransaction] = await tx
        .update(pixTransactions)
        .set({ status: 'CANCELED' })
        .where(
          and(
            eq(pixTransactions.id, transactionId),
            eq(pixTransactions.status, transaction.status),
          ),
        )
        .returning();

      if (!canceledTransaction) {
        throw new ConflictException('A transação foi alterada por outra operação');
      }

      if (
        transaction.status === 'COMPLETED' ||
        (transaction.status === 'PAID' && transaction.senderAccountId)
      ) {
        if (transaction.receiverAccountId) {
          // Débito condicional: só passa se o recebedor ainda tiver o valor
          const [debited] = await tx
            .update(bankAccounts)
            .set({ balance: sql`balance - ${transaction.amount}` })
            .where(
              and(
                eq(bankAccounts.id, transaction.receiverAccountId),
                gte(bankAccounts.balance, transaction.amount),
              ),
            )
            .returning({ id: bankAccounts.id });

          if (!debited) {
            throw new BadRequestException('Saldo do recebedor insuficiente para o estorno');
          }
        }

        if (transaction.senderAccountId) {
          await tx
            .update(bankAccounts)
            .set({ balance: sql`balance + ${transaction.amount}` })
            .where(eq(bankAccounts.id, transaction.senderAccountId));
        }
      }

      return canceledTransaction;
    });

    if (transaction.senderAccountId) {
      await this.notificationService.notify(
        transaction.senderAccountId,
        transaction.id,
        'CANCELED',
        Number(transaction.amount),
        'A sua transação foi cancelada',
      );
    }

    if (transaction.receiverAccountId) {
      await this.notificationService.notify(
        transaction.receiverAccountId,
        transaction.id,
        'CANCELED',
        Number(transaction.amount),
        'Transação recebida foi cancelada',
      );
    }

    return {
      message: 'Transação cancelada com sucesso',
      transaction: result,
    };
  }

  async receiveWebhook(dto: ReceivePixDto) {
    const pixKey = await this.resolvePixKey(dto.pixKey);

    const existing = await this.findByExternalId(dto.externalTransactionId);
    if (existing) return existing;

    const transaction = await this.db.transaction(async (tx) => {
      await tx
        .update(bankAccounts)
        .set({ balance: sql`balance + ${dto.amount}` })
        .where(eq(bankAccounts.id, pixKey.bankAccountId));

      const inserted = await this.addToHistory(tx, {
        receiverAccountId: pixKey.bankAccountId,
        pixKeyId: pixKey.id,
        amount: dto.amount.toString(),
        description: dto.description,
        status: 'COMPLETED',
        type: 'RECEIVE',
        idempotencyKey: dto.externalTransactionId,
      });

      return inserted;
    });

    const notification = await this.notificationService.notify(
      pixKey.bankAccountId,
      transaction.id,
      'RECEIVE',
      dto.amount,
      dto.description,
    );

    return {
      transaction,
      notification,
    };
  }

  // Requisito "Adicionar Transação ao Histórico": único ponto que grava no
  // histórico (pix_transactions). Aceita o db ou uma transação aberta (tx).
  private async addToHistory(
    executor: Pick<NodePgDatabase<Record<string, never>>, 'insert'>,
    values: typeof pixTransactions.$inferInsert,
  ) {
    const [record] = await executor
      .insert(pixTransactions)
      .values(values)
      .returning();

    return record;
  }

  private async getSenderAccount(accountId: string, amount: number) {
    const [account] = await this.db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.id, accountId));

    if (!account) {
      throw new NotFoundException('Conta do remetente não encontrada');
    }

    if (account.status !== 'ACTIVE') {
      throw new BadRequestException('Conta do remetente está bloqueada ou inativa');
    }

    if (account.dailyLimit != null) {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      // Só COMPLETED conta: transação estornada (CANCELED) devolve o limite
      // shortcut: sem lock, duas transferências simultâneas podem passar do limite; usar SELECT ... FOR UPDATE se virar problema
      const [{ total }] = await this.db
        .select({ total: sql<string>`coalesce(sum(${pixTransactions.amount}), 0)` })
        .from(pixTransactions)
        .where(and(
          eq(pixTransactions.senderAccountId, account.id),
          or(
            eq(pixTransactions.status, 'COMPLETED'),
            eq(pixTransactions.status, 'PAID'),
          ),
          gte(pixTransactions.createdAt, startOfDay),
        ));

      // Compara em centavos: em float, 0.1 + 0.2 > 0.3
      const cents = (value: number) => Math.round(value * 100);
      if (cents(Number(total) + amount) > cents(Number(account.dailyLimit))) {
        throw new BadRequestException('Limite diário de transações excedido');
      }
    }

    return account;
  }

  private async resolvePixKey(key: string) {
    const [pixKey] = await this.db
      .select()
      .from(pixKeys)
      .where(eq(pixKeys.key, key));

    if (!pixKey) {
      throw new NotFoundException(`Chave PIX '${key}' não encontrada`);
    }

    return pixKey;
  }

  private async getReceiverAccount(accountId: string) {
    const [account] = await this.db
      .select()
      .from(bankAccounts)
      .where(eq(bankAccounts.id, accountId));

    if (!account) {
      throw new NotFoundException('Conta do destinatário não encontrada');
    }

    if (account.status !== 'ACTIVE') {
      throw new BadRequestException('Conta do destinatário está bloqueada ou inativa');
    }

    return account;
  }

  private async checkIdempotency(idempotencyKey: string) {
    const [existing] = await this.db
      .select()
      .from(pixTransactions)
      .where(eq(pixTransactions.idempotencyKey, idempotencyKey));

    if (existing) {
      throw new ConflictException(
        `Transação com idempotencyKey '${idempotencyKey}' já foi processada`,
      );
    }
  }

  private async findByExternalId(externalTransactionId: string) {
    const [transaction] = await this.db
      .select()
      .from(pixTransactions)
      .where(eq(pixTransactions.idempotencyKey, externalTransactionId));

    return transaction;
  }

  private readonly logger = new Logger(PixTransactionService.name);

  async schedule(senderAccountId: string, dto: SchedulePixDto) {
    const scheduledAt = new Date(dto.scheduledAt);
    if (scheduledAt <= new Date()) {
      throw new BadRequestException('scheduledAt deve ser uma data futura');
    }

    const rawBrCode =
      dto.pixCode?.trim() ||
      (dto.pixKey?.trim().startsWith('000201') ? dto.pixKey.trim() : '');

    let targetKey = dto.pixKey ?? '';
    let paymentAmount = dto.amount;
    if (rawBrCode) {
      const parsedCode = parsePixBrCode(rawBrCode);
      if (!parsedCode) {
        throw new BadRequestException('Código Pix Copia e Cola inválido');
      }
      targetKey = parsedCode.pixKey;
      paymentAmount = parsedCode.amount ? Number(parsedCode.amount) : dto.amount;
    }

    if (!targetKey.trim() || !paymentAmount || paymentAmount <= 0) {
      throw new BadRequestException('Informe a chave Pix e um valor positivo');
    }

    // Valor 0: nada é debitado agora; saldo e limite diário valem na execução.
    await this.getSenderAccount(senderAccountId, 0);
    const receiverPixKey = await this.resolvePixKey(targetKey);

    if (receiverPixKey.bankAccountId === senderAccountId) {
      throw new BadRequestException('Não é possível transferir para si mesmo');
    }

    if (dto.idempotencyKey) {
      await this.checkIdempotency(dto.idempotencyKey);
    }

    const scheduled = await this.addToHistory(this.db, {
      // receiverAccountId só é preenchido na execução: até lá o destinatário não vê nem é notificado.
      senderAccountId,
      pixKeyId: receiverPixKey.id,
      amount: paymentAmount.toString(),
      description: dto.description,
      status: 'SCHEDULED',
      type: 'TRANSFER',
      idempotencyKey: dto.idempotencyKey,
      latitude: dto.latitude,
      longitude: dto.longitude,
      scheduledAt,
    });

    return scheduled;
  }

  async getScheduled(bankAccountId: string) {
    return this.db
      .select()
      .from(pixTransactions)
      .where(and(
        eq(pixTransactions.senderAccountId, bankAccountId),
        eq(pixTransactions.status, 'SCHEDULED'),
      ))
      .orderBy(pixTransactions.scheduledAt);
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async runDueScheduled() {
    const due = await this.db
      .select({ transaction: pixTransactions, pixKey: pixKeys.key })
      .from(pixTransactions)
      .innerJoin(pixKeys, eq(pixKeys.id, pixTransactions.pixKeyId))
      .where(and(
        eq(pixTransactions.status, 'SCHEDULED'),
        lte(pixTransactions.scheduledAt, new Date()),
      ));

    for (const { transaction, pixKey } of due) {
      const senderAccountId = transaction.senderAccountId as string;
      const amount = parseFloat(transaction.amount);

      try {
        await this.transfer(
          senderAccountId,
          { pixKey, amount, description: transaction.description ?? undefined },
          transaction.id,
        );
      } catch (error) {
        if (!(error instanceof HttpException)) {
          // Erro de infraestrutura: continua SCHEDULED e é tentado de novo no próximo ciclo.
          this.logger.error(`Falha ao executar o agendamento ${transaction.id}`, error);
          continue;
        }

        const [failed] = await this.db.update(pixTransactions)
          .set({ status: 'FAILED' })
          .where(and(
            eq(pixTransactions.id, transaction.id),
            eq(pixTransactions.status, 'SCHEDULED'),
          ))
          .returning();

        if (failed) {
          await this.notificationService.notify(
            senderAccountId,
            transaction.id,
            'FAILED',
            amount,
            error.message,
          );
        }
      }
    }
  }
}
