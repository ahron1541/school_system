export function complianceTime(deadline, now) {
  const end = Date.parse(deadline), current = Date.parse(now);
  if (!Number.isFinite(end) || !Number.isFinite(current)) return 'Deadline unavailable';
  const remaining = end - current;
  if (remaining === 0) return 'Due now';
  const minutes = Math.ceil(Math.abs(remaining) / 60000);
  const days = Math.floor(minutes / 1440), hours = Math.floor((minutes % 1440) / 60);
  const duration = days ? `${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} hr` : ''}`
    : hours ? `${hours} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
  return remaining < 0 ? `Overdue by ${duration}` : `${duration} remaining`;
}
