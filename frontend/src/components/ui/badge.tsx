import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  CircleDot,
  Clock,
  PauseCircle,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
const labels: Record<string, string> = {
  ACTIVE: 'Ativa',
  BLOCKED: 'Bloqueada',
  CLOSED: 'Encerrada',
  SUSPENDED: 'Suspensa',
  PENDING: 'Pendente',
  PAID: 'Paga',
  COMPLETED: 'Concluída',
  CANCELED: 'Cancelada',
  SCHEDULED: 'Agendada',
  FAILED: 'Falhou',
  TRANSFER: 'Transferência',
  RECEIVE: 'Recebimento',
  PIX_CHARGE: 'Cobrança',
  USER: 'Geral',
  PERIOD: 'Por período',
  RANDOM: 'Aleatória',
  PHONE: 'Telefone',
  EMAIL: 'E-mail',
};
export const label = (value: string) => labels[value] || value;
// Cor nunca sozinha: todo status leva ícone + texto.
const tones: Record<string, [string, LucideIcon]> = {
  ACTIVE: ['bg-primary/15 text-primary', CheckCircle2],
  PAID: ['bg-primary/15 text-primary', CheckCircle2],
  COMPLETED: ['bg-primary/15 text-primary', CheckCircle2],
  PENDING: ['bg-warning/15 text-warning', Clock],
  SCHEDULED: ['bg-warning/15 text-warning', Clock],
  SUSPENDED: ['bg-warning/15 text-warning', PauseCircle],
  FAILED: ['bg-destructive/15 text-destructive', XCircle],
  BLOCKED: ['bg-destructive/15 text-destructive', Ban],
  CANCELED: ['bg-muted text-muted-foreground', AlertTriangle],
  CLOSED: ['bg-muted text-muted-foreground', XCircle],
};
export function Badge({ value }: { value: string }) {
  const [tone, Icon] = tones[value] ?? [
    'bg-secondary text-secondary-foreground',
    CircleDot,
  ];
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
        tone,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label(value)}
    </span>
  );
}
