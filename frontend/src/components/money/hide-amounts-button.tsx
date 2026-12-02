import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function HideAmountsButton({
  hidden,
  onToggle,
}: {
  hidden: boolean;
  onToggle: () => void;
}) {
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={onToggle}
      aria-pressed={hidden}
      aria-label={hidden ? 'Mostrar valores' : 'Ocultar valores'}
    >
      {hidden ? <EyeOff /> : <Eye />}
    </Button>
  );
}
