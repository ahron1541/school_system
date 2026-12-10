export function studentName(person) {
  const p = person?.nameParts || person?.profile;
  const last = p?.lastName?.trim(), given = p?.givenName?.trim();
  return (last && given ? `${last}, ${[given, p.middleName?.trim(), p.suffix?.trim()].filter(Boolean).join(' ')}` : person?.name || '').toUpperCase();
}
