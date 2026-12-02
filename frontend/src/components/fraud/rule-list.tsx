import { ruleInfo } from '@/lib/fraud';

export function RuleList({ rules }: { rules: string[] }) {
  if (!rules.length)
    return (
      <p className="text-sm text-muted-foreground">Nenhuma regra disparada.</p>
    );
  const total = rules.reduce((sum, r) => sum + ruleInfo(r).weight, 0);
  return (
    <div className="grid gap-2">
      <ul className="grid divide-y divide-border rounded-lg border border-border text-sm">
        {rules.map((code) => {
          const r = ruleInfo(code);
          return (
            <li
              key={code}
              className="flex items-start justify-between gap-3 px-3 py-2"
            >
              <div className="min-w-0">
                <p className="font-medium text-foreground">{r.name}</p>
                {r.description && (
                  <p className="text-xs text-muted-foreground">
                    {r.description}
                  </p>
                )}
              </div>
              <span className="font-medium text-warning tabular-nums">
                +{r.weight}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-right text-sm text-muted-foreground">
        Total: <strong className="text-foreground tabular-nums">{total}</strong>{' '}
        pontos
      </p>
    </div>
  );
}
