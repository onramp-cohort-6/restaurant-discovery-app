// Display helpers for the diner site

// 22 -> "$22 / person"
export function formatPrice(usd: number | null): string | null {
  return usd === null ? null : `$${usd} / person`;
}

// Minutes after midnight -> "11:30 pm", "2 am", "midnight", "noon"
export function formatTimeOfDay(minutes: number): string {
  const minute = ((minutes % 1440) + 1440) % 1440;
  if (minute === 0) return 'midnight';
  if (minute === 720) return 'noon';
  const hours24 = Math.floor(minute / 60);
  const mins = minute % 60;
  const hours12 = hours24 % 12 || 12;
  const suffix = hours24 < 12 ? 'am' : 'pm';
  return mins === 0
    ? `${hours12} ${suffix}`
    : `${hours12}:${String(mins).padStart(2, '0')} ${suffix}`;
}

// 4.5, 6 -> "4.5 (6)"; unrated -> "New"
export function formatRating(avg: number | null, count: number): string {
  return avg === null || count === 0 ? 'New' : `${avg.toFixed(1)} (${count})`;
}

// 18, 25, 22 -> "$18–25 / person"; one price -> "$22 / person"
export function formatPriceRange(prices: (number | null)[]): string | null {
  const known = prices.filter((price): price is number => price !== null);
  if (!known.length) return null;
  const low = Math.min(...known);
  const high = Math.max(...known);
  return low === high ? formatPrice(low) : `$${low}–${high} / person`;
}

// Minutes after midnight -> "11:30", "7:00", "12:00": the clock time without
// am/pm
function clockTime(minutes: number): string {
  const minute = ((minutes % 1440) + 1440) % 1440;
  const hours12 = Math.floor(minute / 60) % 12 || 12;
  return `${hours12}:${String(minute % 60).padStart(2, '0')}`;
}

// One opening period: "12:00 pm – 3:30 pm", "6:00 pm – 2:00 am"
export function formatHoursRange(opensAt: number, closesAt: number): string {
  return `${clockTime(opensAt)} ${halfOfDay(opensAt)} – ${clockTime(closesAt)} ${halfOfDay(closesAt)}`;
}

function halfOfDay(minutes: number): 'am' | 'pm' {
  return ((minutes % 1440) + 1440) % 1440 < 720 ? 'am' : 'pm';
}

const dateFormatter = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'Asia/Beirut',
});

// "Dec 1, 2026", on Beirut's calendar
export function formatDate(value: string | Date): string {
  return dateFormatter.format(new Date(value));
}

// "Rita S." -> "RS", "Cedar & Thyme" -> "CT", for an avatar
export function initials(name: string): string {
  const [first = '', second = ''] = name
    .split(/\s+/)
    .filter((word) => /^\p{L}/u.test(word));
  return (first.charAt(0) + second.charAt(0)).toUpperCase() || '?';
}
