import { ChevronDownIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';

export interface PickMenuOption {
  value: string;
  label: string;
}

interface PickMenuProps {
  label: string;
  value: string;
  options: PickMenuOption[];
  onChange: (value: string) => void;
  className?: string;
  // In a form: marks a missing choice and points at its error message
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

// Pick one from a list. Not a Select: Radix's Select always locks the page's
// scroll while it's open, and a non-modal menu doesn't.
export function PickMenu({
  label,
  value,
  options,
  onChange,
  className,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: PickMenuProps) {
  const current = options.find((option) => option.value === value)?.label;

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          aria-label={`${label}: ${current ?? value}`}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          className={cn(
            'justify-between rounded-xl bg-white px-3 font-normal text-ink',
            className,
          )}
        >
          <span className="truncate">{current}</span>
          <ChevronDownIcon className="size-4 opacity-50" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        hideWhenDetached
        className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] min-w-(--radix-dropdown-menu-trigger-width) overscroll-contain"
      >
        <DropdownMenuRadioGroup value={value} onValueChange={onChange}>
          {options.map((option) => (
            <DropdownMenuRadioItem key={option.value} value={option.value}>
              {option.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
