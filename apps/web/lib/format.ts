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
