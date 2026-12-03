export function haversineMeters(
  a: [number, number],
  b: [number, number],
): number {
  const [lon1, lat1] = a;
  const [lon2, lat2] = b;
  const R = 6_371_008.8;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const sinLat = Math.sin(dLat / 2);
  const sinLon = Math.sin(dLon / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * sinLon * sinLon;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

export function formatProximityLabel(meters: number | null): string | null {
  if (meters === null || !Number.isFinite(meters) || meters < 0) return null;
  if (meters <= 150) return `En parcela (${Math.round(meters)} m)`;
  if (meters < 1000) return `A ${Math.round(meters)} m de la parcela`;
  const km = (Math.round(meters / 100) / 10).toFixed(1).replace('.', ',');
  return `A ${km} km de la parcela`;
}

export function formatStorageQuota(
  usageBytes?: number,
  quotaBytes?: number,
): string | null {
  if (
    typeof usageBytes !== 'number' ||
    typeof quotaBytes !== 'number' ||
    quotaBytes <= 0
  ) {
    return null;
  }
  const mb = (bytes: number) => Math.max(0, Math.round(bytes / (1024 * 1024)));
  return `${mb(usageBytes)} MB / ${mb(quotaBytes)} MB locales`;
}
