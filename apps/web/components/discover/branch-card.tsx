import Link from 'next/link';
import { Star } from 'lucide-react';
import type { BranchCard as BranchCardData } from '@repo/contracts';
import { formatPrice, formatRating, formatTimeOfDay } from '@/lib/format';

const MAX_TAGS = 3;

interface BranchCardProps {
  branch: BranchCardData;
  // Tags the diner filtered on, shown first
  highlightTags?: string[];
}

// No status without hours: unknown isn't closed
export function OpenStatus({ branch }: { branch: BranchCardData }) {
  if (!branch.hasHours) return null;
  return branch.openUntil === null ? (
    <span className="font-semibold text-terracotta-dark">Closed now</span>
  ) : (
    <span className="font-semibold text-olive">
      Open until {formatTimeOfDay(branch.openUntil)}
    </span>
  );
}

export function BranchCard({ branch, highlightTags = [] }: BranchCardProps) {
  const href = `/branches/${branch.id}`;
  const tags = [...branch.tags]
    .sort(
      (a, b) =>
        Number(highlightTags.includes(b.slug)) -
        Number(highlightTags.includes(a.slug)),
    )
    .slice(0, MAX_TAGS);
  const price = formatPrice(branch.avgPricePerPerson);

  return (
    <article className="flex flex-wrap overflow-hidden rounded-[20px] border border-line bg-white">
      {/* No photos in the catalogue yet: a placeholder until branch photos land */}
      <Link
        href={href}
        tabIndex={-1}
        aria-hidden
        className="relative block min-h-40 flex-[1_1_200px] bg-[repeating-linear-gradient(135deg,#efe8de_0_12px,#f6f1e9_12px_24px)]"
      >
        <span className="absolute bottom-3 left-3 rounded-full bg-white/90 px-2.5 py-1 text-xs font-medium text-ink-muted">
          {branch.cuisine.name}
        </span>
      </Link>
      <div className="flex min-w-0 flex-[999_1_300px] flex-col gap-2 px-5 py-[18px]">
        <Link href={href} className="group w-fit">
          <h3 className="font-display text-[21px] leading-tight font-bold tracking-[-0.02em] group-hover:text-terracotta">
            {branch.name}
          </h3>
        </Link>
        <p className="flex flex-wrap items-center gap-x-0 gap-y-1 text-sm text-ink-muted [&>span+span]:before:mx-[7px] [&>span+span]:before:text-[#a89887] [&>span+span]:before:content-['·']">
          <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
            <Star className="size-4 fill-star text-star" aria-hidden />
            {formatRating(branch.ratingAvg, branch.ratingCount)}
          </span>
          <span>{branch.cuisine.name}</span>
          <span>{branch.area.name}</span>
          {price && <span>{price}</span>}
          <OpenStatus branch={branch} />
        </p>
        {tags.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label="Tags">
            {tags.map((tag) => (
              <li
                key={tag.slug}
                className="inline-flex h-[26px] items-center rounded-full bg-sand px-2.5 text-[13px] font-medium whitespace-nowrap text-[#4a3e35]"
              >
                {tag.name}
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}
