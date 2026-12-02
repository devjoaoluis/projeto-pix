import { FRAUD_THRESHOLD } from '@/lib/fraud';
import { cn } from '@/lib/utils';

export function RiskMeter({ score }: { score: number }) {
  const value = Math.max(0, Math.min(100, score));
  const level =
    value >= FRAUD_THRESHOLD ? 'high' : value >= 40 ? 'medium' : 'low';
  const color = {
    low: 'bg-primary',
    medium: 'bg-warning',
    high: 'bg-destructive',
  }[level];
  const text = {
    low: 'Risco baixo',
    medium: 'Risco médio',
    high: 'Risco alto: bloqueio',
  }[level];
  return (
    <div className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <strong className="text-foreground tabular-nums">{value} de 100</strong>
        <span
          className={cn(
            'text-xs',
            level === 'high'
              ? 'text-destructive'
              : level === 'medium'
                ? 'text-warning'
                : 'text-muted-foreground',
          )}
        >
          {text}
        </span>
      </div>
      <div
        role="meter"
        aria-label="Score de risco de fraude"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        aria-valuetext={`${value} de 100. ${text}`}
        className="relative mb-6 h-3 rounded-full bg-muted"
      >
        <div
          className={cn('h-full rounded-full transition-all', color)}
          style={{ width: `${value}%` }}
        />
        <div
          className="absolute -top-1 -bottom-1 w-0.5 bg-foreground"
          style={{ left: `${FRAUD_THRESHOLD}%` }}
          aria-hidden
        >
          <span className="absolute top-full mt-1 -translate-x-1/2 text-xs whitespace-nowrap text-muted-foreground">
            {FRAUD_THRESHOLD} · limite de bloqueio
          </span>
        </div>
      </div>
    </div>
  );
}
