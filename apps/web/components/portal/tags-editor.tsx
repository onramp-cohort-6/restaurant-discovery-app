'use client';

import { Plus, X } from 'lucide-react';
import type { TagSource } from '@repo/contracts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { useEditor } from './editor-context';

// Where a tag came from, as the design labels it. To an admin, an owner's tag
// isn't "You".
const SOURCE_LABEL: Record<TagSource, string> = {
  IMPORT: 'Imported',
  OWNER: 'You',
  AI: 'From reviews',
  ADMIN: 'Tawla',
};
const SOURCE_STYLE: Record<TagSource, string> = {
  IMPORT: 'bg-sand text-ink-muted',
  OWNER: 'bg-[#e4ecf7] text-[#2b4a73]',
  AI: 'bg-terracotta-soft text-terracotta-dark',
  ADMIN: 'bg-sand text-ink-muted',
};

interface TagsEditorProps {
  value: string[];
  onChange: (value: string[]) => void;
  options: { slug: string; name: string }[];
  // The saved tags' sources; one added here is the caller's
  sources: Record<string, TagSource>;
  disabled?: boolean;
}

// "Ambiance tags", design Option A. Tags come from the shared list diners
// filter by, so a new one is picked from it rather than typed.
export function TagsEditor({
  value,
  onChange,
  options,
  sources,
  disabled,
}: TagsEditorProps) {
  const { isAdmin } = useEditor();
  const names = new Map(options.map((tag) => [tag.slug, tag.name]));
  const available = options.filter((tag) => !value.includes(tag.slug));

  return (
    <div className="flex flex-col gap-3">
      {value.length === 0 && (
        <p className="text-sm text-ink-muted">No tags yet.</p>
      )}
      <ul className="flex flex-col gap-2">
        {value.map((slug) => {
          const source = sources[slug] ?? (isAdmin ? 'ADMIN' : 'OWNER');
          const name = names.get(slug) ?? slug;
          return (
            <li key={slug} className="flex items-center gap-2">
              <span className="rounded-full bg-cream-deep px-3 py-1.5 text-sm font-medium">
                {name}
              </span>
              <span
                className={cn(
                  'rounded-full px-2 py-0.5 text-[11px] font-semibold',
                  SOURCE_STYLE[source],
                )}
              >
                {isAdmin && source === 'OWNER' ? 'Owner' : SOURCE_LABEL[source]}
              </span>
              <button
                type="button"
                disabled={disabled}
                onClick={() => onChange(value.filter((s) => s !== slug))}
                aria-label={`Remove ${name}`}
                className="ml-auto inline-flex size-8 items-center justify-center rounded-full border border-line-strong hover:bg-sand"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            disabled={disabled || available.length === 0}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-line-strong bg-white px-4 text-sm font-semibold hover:bg-sand disabled:opacity-60"
          >
            <Plus className="size-4" aria-hidden />
            Add a tag
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="start"
          className="max-h-[min(20rem,var(--radix-dropdown-menu-content-available-height))] overscroll-contain"
        >
          {available.map((tag) => (
            <DropdownMenuItem
              key={tag.slug}
              onSelect={() => onChange([...value, tag.slug])}
            >
              {tag.name}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
