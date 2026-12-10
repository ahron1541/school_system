// History APIs may supply a preformatted 24-hour clock instead of a timestamp.
export function displayClock(value) {
  if (!value) return 'Not recorded';
  const match = /^(\d{1,2}):(\d{2})(?::(\d{2}))?$/.exec(String(value).trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59 || Number(match[3] || 0) > 59) return value;
  const hour = Number(match[1]);
  return `${hour % 12 || 12}:${match[2]}${match[3] ? ':' + match[3] : ''} ${hour < 12 ? 'AM' : 'PM'}`;
}
