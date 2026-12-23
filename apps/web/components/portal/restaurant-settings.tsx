'use client';

import { useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSWRConfig } from 'swr';
import { toast } from './portal-toast';
import { Upload } from 'lucide-react';
import {
  FILE_UPLOAD_FIELD,
  UPLOAD_LIMITS,
  portalRestaurantUpdateRequestSchema,
  type PortalRestaurantResponse,
  type PortalRestaurantUpdateInput,
  type PortalRestaurantUpdateRequest,
} from '@repo/contracts';
import { useCatalogueOptions } from '@/hooks/use-catalogue-options';
import { usePortalContext } from '@/hooks/use-portal';
import {
  PORTAL_RESTAURANT_KEY,
  usePortalRestaurant,
} from '@/hooks/use-portal-restaurant';
import { apiDelete, apiPatch, apiPostForm } from '@/lib/api';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/discover/load-error';
import { PickMenu } from '@/components/discover/pick-menu';
import { describedBy, FieldRow } from '@/components/claims/claim-ui';
import {
  PortalCard,
  PortalHeader,
  PortalNotice,
  PRIMARY_BUTTON,
  SECONDARY_BUTTON,
  Spinner,
  errorMessage,
} from './portal-ui';
import { RestaurantMark } from './restaurant-mark';

const LOGO = UPLOAD_LIMITS.restaurantLogo;

// "Restaurant settings", design Option A (owner only): name, logo,
// description and cuisine, shown on the restaurant page and every branch page
export function RestaurantSettings() {
  const portal = usePortalContext();
  const isOwner = portal.data?.role === 'OWNER';
  const restaurant = usePortalRestaurant(isOwner);
  const catalogue = useCatalogueOptions();

  if (portal.data && !isOwner) {
    return (
      <PortalNotice title="Only the owner can change restaurant settings">
        You can edit your branch’s details, hours, photos and tags from
        Branches.
      </PortalNotice>
    );
  }
  const failed = restaurant.error ?? catalogue.error;
  if (failed && !(restaurant.data && catalogue.data)) {
    return (
      <LoadError
        error={failed}
        what="page"
        onRetry={() => {
          void restaurant.mutate();
          void catalogue.mutate();
        }}
      />
    );
  }
  if (!restaurant.data || !catalogue.data) {
    return <Skeleton aria-busy className="h-[480px] rounded-[20px] bg-sand" />;
  }

  return (
    <div className="flex max-w-[680px] flex-col gap-6">
      <PortalHeader eyebrow="Owner only" title="Restaurant settings" />
      <p className="leading-normal text-[#3A2A1C]">
        These details show on the restaurant page and on all{' '}
        {restaurant.data.branchCount}{' '}
        {restaurant.data.branchCount === 1 ? 'branch page' : 'branch pages'}.
      </p>
      <SettingsForm
        restaurant={restaurant.data}
        cuisines={catalogue.data.cuisines}
      />
    </div>
  );
}

function SettingsForm({
  restaurant,
  cuisines,
}: {
  restaurant: PortalRestaurantResponse;
  cuisines: { slug: string; name: string }[];
}) {
  const { mutate } = useSWRConfig();
  const toValues = (r: PortalRestaurantResponse) => ({
    name: r.name,
    description: r.description ?? '',
    cuisineSlug: r.cuisine.slug,
  });
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<
    PortalRestaurantUpdateInput,
    unknown,
    PortalRestaurantUpdateRequest
  >({
    resolver: zodResolver(portalRestaurantUpdateRequestSchema),
    defaultValues: toValues(restaurant),
  });

  // The shell shows the name and logo too. The response is shown at once,
  // then read again: a slower response to an earlier change (a save that
  // started before the logo was removed) mustn't be the one that stays.
  const saved = async (next: PortalRestaurantResponse) => {
    await mutate(PORTAL_RESTAURANT_KEY, next);
    void mutate('/portal');
  };

  const onSubmit = async (data: PortalRestaurantUpdateRequest) => {
    try {
      const next = await apiPatch<PortalRestaurantResponse>(
        PORTAL_RESTAURANT_KEY,
        data,
      );
      await saved(next);
      reset(toValues(next));
      toast.success('Restaurant settings saved.');
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <PortalCard>
        {/* Locked while saving, so nothing typed meanwhile is overwritten */}
        <fieldset disabled={isSubmitting} className="contents">
          <FieldRow
            id="name"
            label="Restaurant name"
            error={errors.name?.message}
          >
            <input
              id="name"
              aria-invalid={!!errors.name}
              aria-describedby={describedBy('name', errors.name)}
              {...register('name')}
            />
          </FieldRow>

          <LogoField restaurant={restaurant} onSaved={saved} />

          <FieldRow
            id="description"
            label="Description"
            error={errors.description?.message}
          >
            <textarea
              id="description"
              rows={4}
              aria-invalid={!!errors.description}
              aria-describedby={describedBy('description', errors.description)}
              {...register('description')}
            />
          </FieldRow>

          <div className="flex flex-col gap-1.5">
            <span id="cuisine-label" className="text-sm font-semibold">
              Cuisine
            </span>
            <Controller
              control={control}
              name="cuisineSlug"
              render={({ field }) => (
                <PickMenu
                  label="Cuisine"
                  value={field.value ?? ''}
                  options={cuisines.map((c) => ({
                    value: c.slug,
                    label: c.name,
                  }))}
                  onChange={field.onChange}
                  className="min-h-11 w-full"
                />
              )}
            />
          </div>
        </fieldset>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            disabled={!isDirty || isSubmitting}
            onClick={() => reset(toValues(restaurant))}
            className={SECONDARY_BUTTON}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isSubmitting}
            className={PRIMARY_BUTTON}
          >
            <Spinner show={isSubmitting} />
            Save changes
          </button>
        </div>
      </PortalCard>
    </form>
  );
}

// The logo is saved as soon as it is picked or removed, apart from the form
function LogoField({
  restaurant,
  onSaved,
}: {
  restaurant: PortalRestaurantResponse;
  onSaved: (next: PortalRestaurantResponse) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const run = async (work: () => Promise<PortalRestaurantResponse>) => {
    setBusy(true);
    try {
      await onSaved(await work());
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const upload = (file: File) => {
    const types: readonly string[] = LOGO.contentTypes;
    if (!types.includes(file.type)) {
      toast.error('Upload a JPEG, PNG or WebP image.');
      return;
    }
    if (file.size > LOGO.maxBytes) {
      toast.error(
        `The logo must be ${LOGO.maxBytes / (1024 * 1024)} MB or less.`,
      );
      return;
    }
    const body = new FormData();
    body.append(FILE_UPLOAD_FIELD, file);
    void run(() =>
      apiPostForm<PortalRestaurantResponse>(
        `${PORTAL_RESTAURANT_KEY}/logo`,
        body,
      ),
    );
  };

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">Logo</span>
      <div className="flex flex-wrap items-center gap-3">
        <RestaurantMark
          name={restaurant.name}
          logoUrl={restaurant.logoUrl}
          className="size-16 rounded-2xl text-xl"
        />
        <input
          ref={input}
          type="file"
          accept={LOGO.contentTypes.join(',')}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) upload(file);
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          className={SECONDARY_BUTTON}
        >
          {busy ? <Spinner show /> : <Upload className="size-4" aria-hidden />}
          {restaurant.logoUrl ? 'Replace logo' : 'Upload logo'}
        </button>
        {restaurant.logoUrl && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(() =>
                apiDelete<PortalRestaurantResponse>(
                  `${PORTAL_RESTAURANT_KEY}/logo`,
                ),
              )
            }
            className="text-sm font-semibold text-ink-muted underline underline-offset-2 hover:text-ink disabled:opacity-60"
          >
            Remove
          </button>
        )}
      </div>
      <p className="text-xs text-ink-muted">
        JPEG, PNG or WebP, up to {LOGO.maxBytes / (1024 * 1024)} MB. Square
        works best.
      </p>
    </div>
  );
}
