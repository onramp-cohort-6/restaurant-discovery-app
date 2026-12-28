import type { ReactNode } from 'react';
import type {
  AiSearchFilters,
  CatalogueOptionsResponse,
} from '@repo/contracts';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { ClockIcon, CloseIcon, PlusIcon } from './icons';
import { PRICE_LIMITS } from './search-filters';

const CHIP =
  'inline-flex min-h-10 items-center gap-1.5 rounded-full border text-sm';
const CHIP_ON = `${CHIP} border-transparent bg-terracotta-soft font-semibold text-terracotta-dark`;
const CHIP_OFF = `${CHIP} border-dashed border-line-strong px-4 font-medium text-ink-muted hover:border-ink hover:text-ink`;

interface ReadFilter {
  id: string;
  kind: 'Cuisine' | 'Price' | 'Ambiance' | 'Area';
  label: string;
  without: AiSearchFilters; // The filters once this one is removed
  leftOut: boolean; // Nothing matched it, so the results ignore it
}

const nameOf = (list: { slug: string; name: string }[] = [], slug: string) =>
  list.find((item) => item.slug === slug)?.name ?? slug;

export function readFilterList(
  filters: AiSearchFilters,
  applied: AiSearchFilters,
  options: CatalogueOptionsResponse | undefined,
): ReadFilter[] {
  const areas = options?.cities.flatMap((city) => city.areas);
  const list = (
    key: 'cuisine' | 'tag' | 'area',
    kind: ReadFilter['kind'],
    names: { slug: string; name: string }[] | undefined,
  ) =>
    filters[key].map((slug) => ({
      id: `${key}:${slug}`,
      kind,
      label: nameOf(names, slug),
      without: {
        ...filters,
        [key]: filters[key].filter((item) => item !== slug),
      },
      leftOut: !applied[key].includes(slug),
    }));

  return [
    ...list('cuisine', 'Cuisine', options?.cuisines),
    ...(filters.maxPrice === null
      ? []
      : [
          {
            id: 'price',
            kind: 'Price' as const,
            label: `Up to $${filters.maxPrice} per person`,
            without: { ...filters, maxPrice: null },
            leftOut: applied.maxPrice === null,
          },
        ]),
    ...list('tag', 'Ambiance', options?.tags),
    ...list('area', 'Area', areas),
    ...(filters.city === null
      ? []
      : [
          {
            id: 'city',
            kind: 'Area' as const,
            label: filters.city,
            without: { ...filters, city: null },
            leftOut: applied.city === null,
          },
        ]),
  ];
}

interface AiSearchChipsProps {
  filters: AiSearchFilters;
  applied: AiSearchFilters;
  options: CatalogueOptionsResponse | undefined;
  onChange: (filters: AiSearchFilters) => void;
}

// "Here's how I read it": the filters the AI found, each one removable
export function AiSearchChips({
  filters,
  applied,
  options,
  onChange,
}: AiSearchChipsProps) {
  const openLeftOut = filters.openNow && !applied.openNow;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm text-ink-muted">Here’s how I read it:</span>
      {readFilterList(filters, applied, options).map((filter) => (
        <span
          key={filter.id}
          className={cn(
            CHIP_ON,
            'pr-1.5 pl-3.5',
            filter.leftOut && 'border-2 border-terracotta',
          )}
        >
          <span className="font-medium text-[#6b4a3c]">{filter.kind}</span>
          <span className={cn(filter.leftOut && 'line-through')}>
            {filter.label}
          </span>
          {filter.leftOut && <span className="font-medium">(left out)</span>}
          <button
            type="button"
            aria-label={`Remove ${filter.label}`}
            onClick={() => onChange(filter.without)}
            className="inline-flex size-7 items-center justify-center rounded-full hover:bg-[rgba(143,46,20,.12)]"
          >
            <CloseIcon size={14} />
          </button>
        </span>
      ))}
      <button
        type="button"
        aria-pressed={filters.openNow}
        onClick={() => onChange({ ...filters, openNow: !filters.openNow })}
        className={
          filters.openNow
            ? cn(
                CHIP_ON,
                'px-3.5 hover:border-terracotta',
                openLeftOut && 'border-2 border-terracotta',
              )
            : CHIP_OFF
        }
      >
        <ClockIcon size={16} />
        <span className={cn(openLeftOut && 'line-through')}>
          {filters.openNow ? 'Open now' : 'Any time'}
        </span>
        {openLeftOut && <span className="font-medium">(left out)</span>}
      </button>
      {options && (
        <AddFilter filters={filters} options={options} onChange={onChange} />
      )}
    </div>
  );
}

function AddFilter({
  filters,
  options,
  onChange,
}: {
  filters: AiSearchFilters;
  options: CatalogueOptionsResponse;
  onChange: (filters: AiSearchFilters) => void;
}) {
  const areas = options.cities
    .flatMap((city) => city.areas)
    .sort((a, b) => a.name.localeCompare(b.name));
  const missing = (key: 'cuisine' | 'tag' | 'area', list: typeof areas) =>
    list
      .filter(({ slug }) => !filters[key].includes(slug))
      .map(({ slug, name }) => (
        <DropdownMenuItem
          key={slug}
          onSelect={() =>
            onChange({
              ...filters,
              // An area replaces the whole city
              city: key === 'area' ? null : filters.city,
              [key]: [...filters[key], slug],
            })
          }
        >
          {name}
        </DropdownMenuItem>
      ));

  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger className={CHIP_OFF}>
        <PlusIcon size={16} />
        Add filter
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="start"
        className="max-h-80 min-w-56 overscroll-contain"
      >
        <Group label="Ambiance and amenities">
          {missing('tag', options.tags)}
        </Group>
        <Group label="Price per person">
          {PRICE_LIMITS.filter((limit) => limit !== filters.maxPrice).map(
            (limit) => (
              <DropdownMenuItem
                key={limit}
                onSelect={() => onChange({ ...filters, maxPrice: limit })}
              >
                Up to ${limit}
              </DropdownMenuItem>
            ),
          )}
        </Group>
        <Group label="Cuisine">{missing('cuisine', options.cuisines)}</Group>
        <Group label="Area">{missing('area', areas)}</Group>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function Group({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <DropdownMenuLabel className="text-ink-muted">{label}</DropdownMenuLabel>
      {children}
    </>
  );
}
