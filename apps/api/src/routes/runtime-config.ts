export type TrustProxySetting =
  boolean | string[] | ((address: string, hop: number) => boolean);

export function parseTrustProxy(raw: string | undefined): TrustProxySetting {
  const value = raw?.trim() ?? '';
  if (!value || value.toLowerCase() === 'false' || value === '0') {
    return false;
  }
  if (value.toLowerCase() === 'true') {
    return true;
  }
  if (/^\d+$/.test(value)) {
    const maxHops = Number.parseInt(value, 10);
    if (maxHops <= 0) return false;
    return (_address: string, hop: number) => hop <= maxHops;
  }
  const entries = value
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
  return entries.length > 0 ? entries : false;
}
