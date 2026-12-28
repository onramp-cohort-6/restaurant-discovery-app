import Link from 'next/link';
import type { AiSearchResult } from '@repo/contracts';
import { formatPrice, formatRating } from '@/lib/format';
import { OpenStatus } from './branch-card';
import { ReasonIcon, StarIcon } from './icons';
import { PhotoPlaceholder } from './photo-placeholder';

const MAX_TAGS = 3;
const META =
  "flex flex-wrap items-center gap-y-1 text-sm text-ink-muted [&>span+span]:before:mx-[7px] [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']";
const TAG =
  'inline-flex h-[26px] items-center rounded-full px-2.5 text-[13px] font-medium whitespace-nowrap';

interface AiResultCardProps {
  branch: AiSearchResult;
  rank: number;
  askedTags: string[]; // Shown first
  maxPrice: number | null;
}

// One AI search result, as in design Option A screen 2. The heart button comes
// with Favourites (Dev 1, M3).
export function AiResultCard({
  branch,
  rank,
  askedTags,
  maxPrice,
}: AiResultCardProps) {
  const href = `/branches/${branch.id}`;
  const price = formatPrice(branch.avgPricePerPerson);
  const isAsked = (slug: string) => Number(askedTags.includes(slug));
  const tags = [...branch.tags]
    .sort((a, b) => isAsked(b.slug) - isAsked(a.slug))
    .slice(0, MAX_TAGS);
  const overBudget =
    maxPrice !== null &&
    branch.avgPricePerPerson !== null &&
    branch.avgPricePerPerson > maxPrice;

  return (
    <article className="flex flex-wrap overflow-hidden rounded-[20px] border border-line bg-white">
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className="block flex-[1_1_230px]"
      >
        <PhotoPlaceholder className="h-full min-h-[210px]">
          <span className="absolute top-3 left-3 inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-ink px-2 text-sm font-bold text-white">
            {rank}
          </span>
        </PhotoPlaceholder>
      </Link>
      <div className="flex min-w-0 flex-[999_1_300px] flex-col gap-2.5 px-[22px] py-5">
        <div className="flex flex-col gap-1.5">
          <Link href={href} className="group w-fit">
            <h3 className="font-display text-[22px] leading-tight font-bold tracking-[-0.02em] group-hover:text-terracotta">
              {branch.name}
            </h3>
          </Link>
          <p className={META}>
            <span>{branch.cuisine.name}</span>
            {price && <span>{price}</span>}
            <span>{branch.area.name}</span>
          </p>
        </div>
        <p className={META}>
          <span className="inline-flex items-center gap-1 font-semibold text-ink">
            <StarIcon size={15} className="text-star" />
            {formatRating(branch.ratingAvg, branch.ratingCount)}
          </span>
          <OpenStatus branch={branch} />
        </p>
        {(tags.length > 0 || overBudget) && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
            {tags.map((tag) => (
              <li key={tag.slug} className={`${TAG} bg-sand text-[#4a3e35]`}>
                {tag.name}
              </li>
            ))}
            {overBudget && (
              <li className={`${TAG} bg-terracotta-soft text-terracotta-dark`}>
                Over budget
              </li>
            )}
          </ul>
        )}
        {branch.reason && (
          <p className="flex items-start gap-2.5 rounded-[14px] bg-cream-deep px-3.5 py-3 text-sm leading-normal text-[#4a3418]">
            <ReasonIcon
              size={16}
              className="mt-0.5 flex-none text-terracotta"
            />
            <span>
              <strong>Why it fits:</strong> {branch.reason}
            </span>
          </p>
        )}
      </div>
    </article>
  );
}
