'use client';

import { useRef } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  portalBranchSaveRequestSchema,
  type PortalAreasResponse,
  type PortalBranchResponse,
  type PortalBranchSaveInput,
  type PortalBranchSaveRequest,
  type TagSource,
} from '@repo/contracts';
import { PickMenu } from '@/components/discover/pick-menu';
import { describedBy, FieldRow } from '@/components/claims/claim-ui';
import { useEditor } from './editor-context';
import { HoursEditor } from './hours-editor';
import { PortalCard, PRIMARY_BUTTON, Spinner } from './portal-ui';
import { TagsEditor } from './tags-editor';

// What the form shows for a saved branch, or a blank one
export function toFormValues(
  branch?: PortalBranchResponse,
): PortalBranchSaveInput {
  return {
    name: branch?.name ?? '',
    areaSlug: branch?.area.slug ?? '',
    address: branch?.address ?? '',
    phone: branch?.phone ?? '',
    mapUrl: branch?.mapUrl ?? '',
    avgPricePerPerson: branch?.avgPricePerPerson ?? null,
    openingHours: branch?.openingHours ?? [],
    tagSlugs: branch?.tags.map((tag) => tag.slug) ?? [],
  };
}

// "" -> null, "22" -> 22; anything else is left for the contract to refuse
const toPrice = (value: unknown) =>
  value === '' || value === null || value === undefined ? null : Number(value);

interface BranchFormProps {
  branch?: PortalBranchResponse;
  areas: PortalAreasResponse;
  tags: { slug: string; name: string }[];
  disabled?: boolean;
  // Locks the form without hiding Save, e.g. while leaving after a save
  busy?: boolean;
  submitLabel: string;
  // `version` is the one the form's values were loaded from. The branch
  // returned, saved or reloaded, becomes the form's new starting point.
  onSubmit: (
    data: PortalBranchSaveRequest,
    version: string | undefined,
  ) => Promise<PortalBranchResponse | void>;
  // Above the cards: the title and links; the Save button is added to it
  header: React.ReactNode;
  // Between the hours and the end of the left column: the photos
  children?: React.ReactNode;
}

// The branch editor's form, design Option A: details, opening hours and
// ambiance tags, saved together. Adding a branch uses it too.
export function BranchForm({
  branch,
  areas,
  tags,
  disabled,
  busy,
  submitLabel,
  onSubmit,
  header,
  children,
}: BranchFormProps) {
  const { isAdmin } = useEditor();
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PortalBranchSaveInput, unknown, PortalBranchSaveRequest>({
    resolver: zodResolver(portalBranchSaveRequestSchema),
    defaultValues: toFormValues(branch),
  });
  // Not the latest fetch: the editor reads the branch again on focus, and
  // saving these values with a newer version would undo that change
  const loadedVersion = useRef(branch?.version);

  const sources: Record<string, TagSource> = Object.fromEntries(
    branch?.tags.map((tag) => [tag.slug, tag.source]) ?? [],
  );
  const areaOptions = areas.cities.flatMap((city) =>
    city.areas.map((area) => ({
      value: area.slug,
      label: area.name === city.name ? area.name : `${area.name}, ${city.name}`,
    })),
  );
  const locked = disabled || busy || isSubmitting;

  const submit = handleSubmit(async (data) => {
    const next = await onSubmit(data, loadedVersion.current);
    if (next) {
      loadedVersion.current = next.version;
      reset(toFormValues(next));
    }
  });

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        {header}
        {!disabled && (
          <button type="submit" disabled={locked} className={PRIMARY_BUTTON}>
            <Spinner show={isSubmitting || !!busy} />
            {submitLabel}
          </button>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-6">
          <PortalCard title="Details">
            <fieldset
              disabled={locked}
              className="grid gap-4 sm:grid-cols-2 [&_input]:disabled:bg-sand [&_input]:disabled:text-ink-muted"
            >
              <FieldRow
                id="name"
                label="Branch name"
                error={errors.name?.message}
                className="sm:col-span-2"
              >
                <input
                  id="name"
                  aria-invalid={!!errors.name}
                  aria-describedby={describedBy('name', errors.name)}
                  {...register('name')}
                />
              </FieldRow>
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="text-sm font-semibold">Area</span>
                <Controller
                  control={control}
                  name="areaSlug"
                  render={({ field }) => (
                    <PickMenu
                      label="Area"
                      value={field.value}
                      options={
                        field.value
                          ? areaOptions
                          : [
                              { value: '', label: 'Pick an area' },
                              ...areaOptions,
                            ]
                      }
                      onChange={field.onChange}
                      className="min-h-11 w-full"
                    />
                  )}
                />
                {errors.areaSlug && (
                  <p className="text-sm text-error">
                    {errors.areaSlug.message}
                  </p>
                )}
              </div>
              <FieldRow
                id="address"
                label="Address"
                error={errors.address?.message}
                className="sm:col-span-2"
              >
                <input
                  id="address"
                  autoComplete="street-address"
                  aria-invalid={!!errors.address}
                  aria-describedby={describedBy('address', errors.address)}
                  {...register('address')}
                />
              </FieldRow>
              <FieldRow id="phone" label="Phone" error={errors.phone?.message}>
                <input
                  id="phone"
                  type="tel"
                  placeholder="+961 1 234 567"
                  aria-invalid={!!errors.phone}
                  aria-describedby={describedBy('phone', errors.phone)}
                  {...register('phone')}
                />
              </FieldRow>
              <FieldRow
                id="avgPricePerPerson"
                label="Average price per person (USD)"
                error={errors.avgPricePerPerson?.message}
              >
                <input
                  id="avgPricePerPerson"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  step={1}
                  aria-invalid={!!errors.avgPricePerPerson}
                  aria-describedby={describedBy(
                    'avgPricePerPerson',
                    errors.avgPricePerPerson,
                  )}
                  {...register('avgPricePerPerson', { setValueAs: toPrice })}
                />
              </FieldRow>
              <FieldRow
                id="mapUrl"
                label="Map link"
                error={errors.mapUrl?.message}
                className="sm:col-span-2"
              >
                <input
                  id="mapUrl"
                  type="url"
                  placeholder="https://maps.google.com/…"
                  aria-invalid={!!errors.mapUrl}
                  aria-describedby={describedBy('mapUrl', errors.mapUrl)}
                  {...register('mapUrl')}
                />
              </FieldRow>
            </fieldset>
          </PortalCard>

          <PortalCard title="Opening hours">
            <p className="-mt-2 text-sm text-ink-muted">
              Beirut time. A closing time earlier than the opening time means
              closing after midnight.
            </p>
            <Controller
              control={control}
              name="openingHours"
              render={({ field }) => (
                <HoursEditor
                  value={field.value}
                  onChange={field.onChange}
                  errorAt={(index) => errors.openingHours?.[index]?.message}
                  disabled={locked}
                />
              )}
            />
            {errors.openingHours?.message && (
              <p className="text-sm text-error">
                {errors.openingHours.message}
              </p>
            )}
          </PortalCard>

          {children}
        </div>

        <PortalCard title="Ambiance tags">
          <p className="-mt-2 text-sm text-ink-muted">
            Diners can search by these. Tags come from the imported listing,
            from {isAdmin ? 'the owner or Tawla' : 'you'}, and from what reviews
            say. A tag you remove doesn’t come back with an import.
          </p>
          <Controller
            control={control}
            name="tagSlugs"
            render={({ field }) => (
              <TagsEditor
                value={field.value}
                onChange={field.onChange}
                options={tags}
                sources={sources}
                disabled={locked}
              />
            )}
          />
          {errors.tagSlugs?.message && (
            <p className="text-sm text-error">{errors.tagSlugs.message}</p>
          )}
        </PortalCard>
      </div>

      {!disabled && (
        <div className="flex justify-end gap-3">
          <button type="submit" disabled={locked} className={PRIMARY_BUTTON}>
            <Spinner show={isSubmitting || !!busy} />
            {submitLabel}
          </button>
        </div>
      )}
    </form>
  );
}
