'use client';

import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import type {
  BranchSearchQuery,
  BranchSearchResponse,
  CatalogueOption,
  CatalogueOptionsResponse,
} from '@repo/contracts';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

export const PRICE_LIMITS = [15, 30, 50];
const SHORT_LIST = 6;
const ANY = 'any';
const CHECKBOX_CLASS =
  'size-[18px] border-line-strong bg-white data-[state=checked]:border-terracotta data-[state=checked]:bg-terracotta';

interface SearchFiltersProps {
  filters: BranchSearchQuery;
  options: CatalogueOptionsResponse | undefined;
  areaCounts: BranchSearchResponse['areaCounts'] | undefined;
  onChange: (patch: Partial<BranchSearchQuery>) => void;
  onClear: () => void;
}

// The area menu holds both cities and areas: "city:Beirut" or "area:hamra"
function areaValue(filters: BranchSearchQuery): string {
  if (filters.area?.[0]) return `area:${filters.area[0]}`;
  if (filters.city) return `city:${filters.city}`;
  return ANY;
}

function toggle(list: string[] | undefined, slug: string, on: boolean) {
  const next = (list ?? []).filter((item) => item !== slug);
  return on ? [...next, slug] : next;
}

export function SearchFilters({
  filters,
  options,
  areaCounts,
  onChange,
  onClear,
}: SearchFiltersProps) {
  // The keyword is applied on Enter, not on every key press. Follow the URL
  // when it changes from outside (Clear all, back button).
  const [keyword, setKeyword] = useState(filters.q ?? '');
  const [appliedKeyword, setAppliedKeyword] = useState(filters.q);
  if (filters.q !== appliedKeyword) {
    setAppliedKeyword(filters.q);
    setKeyword(filters.q ?? '');
  }

  const submitKeyword = (event: FormEvent) => {
    event.preventDefault();
    onChange({ q: keyword.trim() || undefined });
  };

  const prices =
    filters.maxPrice && !PRICE_LIMITS.includes(filters.maxPrice)
      ? [...PRICE_LIMITS, filters.maxPrice].sort((a, b) => a - b)
      : PRICE_LIMITS;

  const cities = options?.cities ?? [];
  const areas = cities
    .flatMap((city) => city.areas)
    .sort((a, b) => a.name.localeCompare(b.name));
  const countIn = (list: CatalogueOption[]) =>
    areaCounts &&
    list.reduce((sum, area) => sum + (areaCounts[area.slug] ?? 0), 0);

  return (
    <aside
      aria-label="Filters"
      className="flex w-full flex-col gap-[22px] rounded-[20px] border border-line bg-white p-5 md:max-w-[300px] md:flex-[1_1_260px]"
    >
      <form role="search" onSubmit={submitKeyword}>
        <label htmlFor="keyword" className="mb-2 block text-sm font-semibold">
          Keyword
        </label>
        <div className="relative">
          <Input
            id="keyword"
            type="search"
            value={keyword}
            onChange={(event) => setKeyword(event.target.value)}
            placeholder="Name, dish, area…"
            maxLength={100}
            className="h-12 rounded-xl border-line-strong bg-white pr-11 text-base"
          />
          <button
            type="submit"
            aria-label="Search"
            className="absolute top-1/2 right-1.5 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-full text-ink-muted hover:bg-sand hover:text-ink"
          >
            <Search className="size-4" />
          </button>
        </div>
      </form>

      <CheckboxGroup
        legend="Cuisine"
        items={options?.cuisines}
        selected={filters.cuisine}
        onToggle={(slug, on) =>
          onChange({ cuisine: toggle(filters.cuisine, slug, on) })
        }
      />

      <div>
        <label htmlFor="price" className="mb-2 block text-sm font-semibold">
          Price per person
        </label>
        <Select
          value={filters.maxPrice ? String(filters.maxPrice) : ANY}
          onValueChange={(value) =>
            onChange({ maxPrice: value === ANY ? undefined : Number(value) })
          }
        >
          <SelectTrigger id="price" className="h-12 w-full rounded-xl bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Any price</SelectItem>
            {prices.map((limit) => (
              <SelectItem key={limit} value={String(limit)}>
                Up to ${limit}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <CheckboxGroup
        legend="Ambiance and amenities"
        items={options?.tags}
        selected={filters.tag}
        onToggle={(slug, on) =>
          onChange({ tag: toggle(filters.tag, slug, on) })
        }
      />

      <div>
        <label htmlFor="area" className="mb-2 block text-sm font-semibold">
          Area
        </label>
        <Select
          value={areaValue(filters)}
          onValueChange={(value) => {
            const [kind, key] = value.split(':') as [string, string];
            onChange({
              area: kind === 'area' ? [key] : undefined,
              city: kind === 'city' ? key : undefined,
            });
          }}
        >
          <SelectTrigger id="area" className="h-12 w-full rounded-xl bg-white">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ANY}>Anywhere in Lebanon</SelectItem>
            {cities
              .filter((city) => city.areas.length > 1)
              .map((city) => (
                <PlaceItem
                  key={city.name}
                  value={`city:${city.name}`}
                  name={`All of ${city.name}`}
                  count={countIn(city.areas)}
                  selected={areaValue(filters)}
                />
              ))}
            {areas.map((area) => (
              <PlaceItem
                key={area.slug}
                value={`area:${area.slug}`}
                name={area.name}
                count={countIn([area])}
                selected={areaValue(filters)}
              />
            ))}
          </SelectContent>
        </Select>
      </div>

      <label className="flex items-center gap-2.5 text-[15px] font-semibold">
        <Checkbox
          className={CHECKBOX_CLASS}
          checked={filters.openNow ?? false}
          onCheckedChange={(checked) =>
            onChange({ openNow: checked === true || undefined })
          }
        />
        Open now
      </label>

      <Button
        type="button"
        variant="outline"
        onClick={onClear}
        className="h-11 rounded-full border-line-strong font-semibold"
      >
        Clear all
      </Button>
    </aside>
  );
}

interface PlaceItemProps {
  value: string;
  name: string;
  count: number | undefined;
  selected: string;
}

// Hidden when the other filters leave nothing there, unless it's the pick
function PlaceItem({ value, name, count, selected }: PlaceItemProps) {
  if (count === 0 && value !== selected) return null;
  return (
    <SelectItem value={value}>
      {count === undefined ? name : `${name} (${count})`}
    </SelectItem>
  );
}

interface CheckboxGroupProps {
  legend: string;
  items: CatalogueOption[] | undefined;
  selected: string[] | undefined;
  onToggle: (slug: string, on: boolean) => void;
}

// A short list with "Show all"; picked items always stay visible
function CheckboxGroup({
  legend,
  items,
  selected,
  onToggle,
}: CheckboxGroupProps) {
  const [expanded, setExpanded] = useState(false);
  const all = items ?? [];
  const visible = expanded
    ? all
    : all.filter(
        (item, index) =>
          index < SHORT_LIST || (selected ?? []).includes(item.slug),
      );

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{legend}</legend>
      {visible.map((item) => (
        <label
          key={item.slug}
          className="flex min-h-8 items-center gap-2.5 text-[15px]"
        >
          <Checkbox
            className={CHECKBOX_CLASS}
            checked={(selected ?? []).includes(item.slug)}
            onCheckedChange={(checked) => onToggle(item.slug, checked === true)}
          />
          {item.name}
        </label>
      ))}
      {all.length > SHORT_LIST && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="w-fit text-sm font-semibold text-terracotta hover:text-terracotta-dark"
        >
          {expanded ? 'Show fewer' : `Show all ${all.length}`}
        </button>
      )}
    </fieldset>
  );
}
