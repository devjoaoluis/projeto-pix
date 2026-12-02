import type { FraudEvaluation } from '@/types/api';

// Deve espelhar src/pix/fraud/fraud.constants.ts do backend (pesos e limite).
export const FRAUD_THRESHOLD = 70;

export const FRAUD_RULES: Record<
  string,
  { name: string; description: string; weight: number }
> = {
  HIGH_VOLUME_SHORT_WINDOW: {
    name: 'Muitas transferências em pouco tempo',
    description: 'Mais de 5 envios da mesma conta em 30 minutos.',
    weight: 30,
  },
  HIGH_AMOUNT: {
    name: 'Valor muito acima do normal',
    description: 'Valor acima de R$ 5.000 ou 10 vezes a média da conta.',
    weight: 20,
  },
  ODD_HOUR_HIGH_AMOUNT: {
    name: 'Valor alto de madrugada',
    description: 'Transferência de R$ 2.000 ou mais entre 0h e 6h.',
    weight: 15,
  },
  STRUCTURING: {
    name: 'Valores fracionados',
    description: 'Vários valores médios em 1 hora que somam mais de R$ 5.000.',
    weight: 30,
  },
  NEW_PIX_KEY: {
    name: 'Chave Pix recém-cadastrada',
    description: 'O destinatário criou a chave Pix há menos de 24 horas.',
    weight: 20,
  },
  BLOCKED_RECEIVER: {
    name: 'Destinatário bloqueado',
    description: 'A conta de destino está bloqueada.',
    weight: 40,
  },
  RAPID_IN_OUT: {
    name: 'Dinheiro entra e sai rápido',
    description: 'Quase tudo que entrou na conta saiu em 30 minutos.',
    weight: 35,
  },
  MANY_RECEIVERS: {
    name: 'Muitos destinatários diferentes',
    description: 'Mais de 5 destinatários distintos em 2 horas.',
    weight: 25,
  },
  SELF_TRANSFER_DIFFERENT_ACCOUNTS: {
    name: 'Entre contas do mesmo titular',
    description: 'Transferência entre contas diferentes do mesmo titular.',
    weight: 30,
  },
};

export const ruleInfo = (code: string) =>
  FRAUD_RULES[code] ?? { name: code, description: '', weight: 0 };

// Último resultado por conta, para a "Análise de risco" da tela de contas.
const lastKey = (id: string) => `pix:last-fraud:${id}`;
export function saveLastFraud(accountId: string, ev: FraudEvaluation) {
  try {
    localStorage.setItem(lastKey(accountId), JSON.stringify(ev));
  } catch {
    /* sem armazenamento: a análise mostra só as regras */
  }
}
export function loadLastFraud(accountId: string): FraudEvaluation | null {
  try {
    const raw = localStorage.getItem(lastKey(accountId));
    return raw ? (JSON.parse(raw) as FraudEvaluation) : null;
  } catch {
    return null;
  }
}
