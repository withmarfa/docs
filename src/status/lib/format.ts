// Nothing here reads the client's clock or locale, which would differ between server render and hydration: each function takes `now` and formats in UTC.

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatAbsolute(epochSeconds: number): string {
  const d = new Date(epochSeconds * 1000);
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${hh}:${mm} UTC`;
}

export function formatAge(epochSeconds: number, nowSeconds: number): string {
  const seconds = Math.max(0, nowSeconds - epochSeconds);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'} ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hour${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${Math.max(1, Math.round(seconds))} seconds`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`;
  const hours = Math.floor(minutes / 60);
  if (hours >= 24) {
    const days = Math.floor(hours / 24);
    const spare = hours % 24;
    const head = `${days} day${days === 1 ? '' : 's'}`;
    return spare === 0 ? head : `${head} ${spare} hour${spare === 1 ? '' : 's'}`;
  }
  const rest = minutes % 60;
  const head = `${hours} hour${hours === 1 ? '' : 's'}`;
  return rest === 0 ? head : `${head} ${rest} minute${rest === 1 ? '' : 's'}`;
}

// A chart's span in the unit that reads true: a series 22 minutes long is not "1h".
export function formatSpan(seconds: number, style: 'short' | 'long'): string {
  const inMinutes = seconds < 90 * 60;
  const amount = Math.max(1, Math.round(seconds / (inMinutes ? 60 : 3600)));
  if (style === 'short') return `${amount}${inMinutes ? 'm' : 'h'}`;
  return `${amount} ${inMinutes ? 'minute' : 'hour'}${amount === 1 ? '' : 's'}`;
}

// Two decimals, never rounded up to a clean 100%: a minute's outage in ninety days is 99.9992%, and "100%" would contradict the incident list.
export function formatUptime(fraction: number): string {
  const percent = fraction * 100;
  if (fraction < 1 && percent > 99.99) return '99.99%';
  return `${percent.toFixed(2)}%`;
}
