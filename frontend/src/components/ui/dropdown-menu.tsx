import * as Dropdown from '@radix-ui/react-dropdown-menu';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './button';
export function ActionMenu({
  items,
}: {
  items: { label: string; action: () => void; danger?: boolean }[];
}) {
  return (
    <Dropdown.Root>
      <Dropdown.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label="Abrir ações">
          <MoreHorizontal size={20} />
        </Button>
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          className="z-50 min-w-48 rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-xl"
          align="end"
          sideOffset={5}
        >
          {items.map((item) => (
            <Dropdown.Item
              key={item.label}
              className={cn(
                'cursor-pointer rounded-md px-3 py-2 text-sm outline-none select-none data-[highlighted]:bg-accent',
                item.danger && 'text-destructive',
              )}
              onSelect={item.action}
            >
              {item.label}
            </Dropdown.Item>
          ))}
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}
