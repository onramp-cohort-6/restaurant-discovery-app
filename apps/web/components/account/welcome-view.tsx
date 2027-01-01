'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { FAVOURITE_CUISINE_COUNT } from '@repo/contracts';
import { PRIMARY_BUTTON } from '@/components/reviews/styles';
import { useSaveCuisines } from '@/hooks/use-account';
import { useUser } from '@/hooks/use-auth';
import { errorMessage } from '@/lib/api';
import { rememberCuisinesSkipped } from '@/lib/cuisines-skipped';
import { CuisinePicker } from './cuisine-picker';

// "Pick your top 3 cuisines", as in design Option A. Picking is optional, so
// it can be skipped, and is then not offered again on this browser.
export function WelcomeView() {
  const router = useRouter();
  const { user } = useUser();
  const saveCuisines = useSaveCuisines();
  const [picked, setPicked] = useState<string[]>([]);
  const [isSaving, setIsSaving] = useState(false);

  // Nothing to pick: staff, admins and diners who already did. Saving the
  // picks ends up here too.
  const isDone = user?.needsCuisines === false;
  useEffect(() => {
    if (isDone) router.replace('/search');
  }, [isDone, router]);

  const save = async () => {
    setIsSaving(true);
    try {
      await saveCuisines(picked);
      toast.success('Your cuisines are saved.');
    } catch (error) {
      toast.error(errorMessage(error));
      setIsSaving(false);
    }
  };

  const skip = () => {
    if (user) rememberCuisinesSkipped(user.id);
    router.replace('/search');
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <p className="text-[13px] font-semibold tracking-[0.06em] text-ink-muted uppercase">
          Last step
        </p>
        <h1 className="font-display text-[32px] leading-tight font-bold tracking-[-0.02em] sm:text-5xl">
          Pick your top {FAVOURITE_CUISINE_COUNT} cuisines
        </h1>
        <p className="text-base leading-normal text-[#3a2a1c]">
          We’ll use them for your first “For you” picks, until you’ve saved and
          reviewed a few places.
        </p>
      </div>

      <CuisinePicker
        value={picked}
        onChange={setPicked}
        disabled={isSaving || isDone}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <p role="status" className="font-semibold">
          {picked.length} of {FAVOURITE_CUISINE_COUNT} picked
        </p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={skip}
            disabled={isSaving || isDone}
            className="min-h-11 px-3 text-[15px] font-semibold hover:text-terracotta"
          >
            Skip for now
          </button>
          <button
            type="button"
            onClick={save}
            disabled={
              picked.length !== FAVOURITE_CUISINE_COUNT || isSaving || isDone
            }
            className={PRIMARY_BUTTON}
          >
            {isSaving && (
              <Loader2 className="size-4 animate-spin" aria-hidden />
            )}
            Finish
          </button>
        </div>
      </div>
    </>
  );
}
