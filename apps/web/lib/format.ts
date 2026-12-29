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

// An opening period as the design writes it: 720, 1320 -> "12 – 10 pm";
// 660, 1410 -> "11 am – 11:30 pm"; 1080, 1560 -> "6 pm – 2 am";
// 660, 1440 -> "11 am – 12 am"; 0, 1440 -> "Open 24 hours"
export function formatHoursRange(opensAt: number, closesAt: number): string {
  if (closesAt - opensAt >= 1440) return 'Open 24 hours';
  const opens = clockParts(opensAt);
  const closes = clockParts(closesAt);
  // One am/pm only when both times fall in the same half of the same day
  return Math.floor(opensAt / 720) === Math.floor(closesAt / 720)
    ? `${opens.time} – ${closes.time} ${closes.suffix}`
    : `${opens.time} ${opens.suffix} – ${closes.time} ${closes.suffix}`;
}

// One time as the design writes it: 1410 -> "11:30 pm", 720 -> "12 pm"
export function formatClock(minutes: number): string {
  const { time, suffix } = clockParts(minutes);
  return `${time} ${suffix}`;
}

// Minutes after midnight -> "12" or "11:30", with "am" or "pm" apart
function clockParts(minutes: number): { time: string; suffix: string } {
  const minute = ((minutes % 1440) + 1440) % 1440;
  const hours24 = Math.floor(minute / 60);
  const mins = minute % 60;
  const hours12 = hours24 % 12 || 12;
  return {
    time:
      mins === 0 ? `${hours12}` : `${hours12}:${String(mins).padStart(2, '0')}`,
    suffix: hours24 < 12 ? 'am' : 'pm',
  };
}

// "$22 per person", or a range across branches: "$22–26 per person"
export function formatPricePerPerson(
  min: number | null,
  max: number | null = min,
): string | null {
  if (min === null || max === null) return null;
  return min === max ? `$${min} per person` : `$${min}–${max} per person`;
}

const reviewDate = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Beirut',
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

// "Dec 1, 2026"
export function formatDate(date: string | Date): string {
  return reviewDate.format(new Date(date));
}

const DAY_MS = 24 * 60 * 60 * 1000;

// "Today", "Yesterday" or "Dec 1, 2026", by Beirut's calendar
export function formatDay(date: string | Date): string {
  const day = formatDate(date);
  const now = new Date();
  if (day === formatDate(now)) return 'Today';
  const yesterday = formatDate(new Date(now.getTime() - DAY_MS));
  return day === yesterday ? 'Yesterday' : day;
}

// "820 KB", "1.2 MB": a file's size, as the claim form shows it
export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`;
}

const LETTER = /\p{L}/u;

// "Maya M." -> "MM", "Cedar & Thyme" -> "CT"
export function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter((word) => LETTER.test(word))
    .slice(0, 2)
    .map((word) => word.match(LETTER)?.[0] ?? '')
    .join('')
    .toUpperCase();
}

const beirutParts = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Beirut',
  weekday: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// The day (0 = Sunday, like OpeningHours.dayOfWeek) and minute in Beirut,
// whatever the visitor's own timezone
export function beirutNow(date: Date = new Date()): {
  dayOfWeek: number;
  minute: number;
} {
  const parts = Object.fromEntries(
    beirutParts.formatToParts(date).map((part) => [part.type, part.value]),
  );
  return {
    dayOfWeek: WEEKDAYS.indexOf(parts.weekday ?? ''),
    minute: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

// Only http(s) links from listing data become clickable
export function safeExternalUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

const reviewTime = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Beirut',
  hour: 'numeric',
  minute: '2-digit',
});

// "Dec 1, 2026 at 3:40 pm"
export function formatDateTime(date: string | Date): string {
  const time = reviewTime.format(new Date(date)).toLowerCase();
  return `${formatDate(date)} at ${time}`;
}
