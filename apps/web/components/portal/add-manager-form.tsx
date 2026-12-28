'use client';

import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from './portal-toast';
import {
  portalStaffAddRequestSchema,
  type PortalBranchListItem,
  type PortalStaffAddRequest,
  type PortalStaffResponse,
} from '@repo/contracts';
import { PORTAL_STAFF_KEY } from '@/hooks/use-portal-staff';
import { apiPost } from '@/lib/api';
import { PickMenu } from '@/components/discover/pick-menu';
import { describedBy, errorId, FieldRow } from '@/components/claims/claim-ui';
import { PortalCard, PRIMARY_BUTTON, Spinner, errorMessage } from './portal-ui';

export const branchOptions = (branches: PortalBranchListItem[]) =>
  branches.map((branch) => ({ value: branch.id, label: branch.name }));

// The design's "Invite a branch manager", without the invitation: the account
// must exist, and it becomes a manager at once
export function AddManagerForm({
  branches,
  onSaved,
}: {
  branches: PortalBranchListItem[];
  onSaved: (next: PortalStaffResponse) => Promise<void>;
}) {
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PortalStaffAddRequest>({
    resolver: zodResolver(portalStaffAddRequestSchema),
    defaultValues: { email: '', branchId: '' },
  });

  const onSubmit = async (data: PortalStaffAddRequest) => {
    try {
      await onSaved(await apiPost<PortalStaffResponse>(PORTAL_STAFF_KEY, data));
      reset();
      toast.success(`${data.email} is now a manager.`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="max-w-[640px]"
    >
      <PortalCard title="Add a branch manager">
        <p className="text-sm text-ink-muted">
          They need a Tawla account first. Enter the email they sign in with.
        </p>
        <fieldset disabled={isSubmitting} className="contents">
          <FieldRow id="email" label="Email" error={errors.email?.message}>
            <input
              id="email"
              type="email"
              autoComplete="off"
              aria-required
              placeholder="name@example.com"
              aria-invalid={!!errors.email}
              aria-describedby={describedBy('email', errors.email)}
              {...register('email')}
            />
          </FieldRow>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">Branch they manage</span>
            <Controller
              control={control}
              name="branchId"
              render={({ field }) => (
                <PickMenu
                  label="Branch they manage"
                  value={field.value}
                  options={[
                    ...(field.value
                      ? []
                      : [{ value: '', label: 'Pick a branch' }]),
                    ...branchOptions(branches),
                  ]}
                  onChange={field.onChange}
                  className="min-h-11 w-full"
                  aria-invalid={!!errors.branchId}
                  aria-describedby={describedBy('branch', errors.branchId)}
                />
              )}
            />
            {errors.branchId && (
              <p
                id={errorId('branch')}
                role="alert"
                className="text-sm text-error"
              >
                {errors.branchId.message}
              </p>
            )}
          </div>
        </fieldset>
        <button
          type="submit"
          disabled={isSubmitting}
          className={`${PRIMARY_BUTTON} self-start`}
        >
          <Spinner show={isSubmitting} />
          Add manager
        </button>
      </PortalCard>
    </form>
  );
}
