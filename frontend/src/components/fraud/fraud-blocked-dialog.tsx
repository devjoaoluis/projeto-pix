import { Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import type { FraudEvaluation } from '@/types/api';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { RiskMeter } from './risk-meter';
import { RuleList } from './rule-list';

export function FraudBlockedDialog({
  evaluation,
  accountId,
  onClose,
}: {
  evaluation?: FraudEvaluation;
  /** Conta bloqueada: o link abre a análise de risco dela em Contas. */
  accountId?: string;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={!!evaluation}
      onOpenChange={(v) => !v && onClose()}
      title="Transferência bloqueada por segurança"
      description="A transferência foi processada e, em seguida, a conta de origem foi bloqueada por suspeita de fraude. Ela só pode ser liberada pela análise de segurança."
    >
      {evaluation && (
        <>
          <div className="flex justify-center py-1">
            <span className="flex size-14 items-center justify-center rounded-full bg-destructive/15 text-destructive">
              <ShieldAlert size={30} aria-hidden />
            </span>
          </div>
          <Card className="grid gap-4 p-4">
            <h3 className="text-sm font-semibold">
              Por que isso aconteceu (modo demonstração)
            </h3>
            <RiskMeter score={evaluation.score} />
            <RuleList rules={evaluation.triggeredRules} />
            <p className="text-xs text-muted-foreground">
              Em um banco real, essas regras não ficam visíveis ao cliente.
            </p>
          </Card>
          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Button variant="outline" asChild>
              <Link
                to={accountId ? `/contas?analise=${accountId}` : '/contas'}
                onClick={onClose}
              >
                Ver análise de risco
              </Link>
            </Button>
            <Button onClick={onClose}>Entendi</Button>
          </div>
        </>
      )}
    </Dialog>
  );
}
