import { describe, expect, it } from 'vitest';
import {
  formatProximityLabel,
  formatStorageQuota,
  haversineMeters,
} from '../../apps/web/src/lib/field-helpers.ts';

describe('field GPS proximity and offline storage helpers', () => {
  it('computes geodesic distance in meters and formats honest proximity labels', () => {
    expect(haversineMeters([-80.65, -4.84], [-80.65, -4.84])).toBe(0);
    // ~0.001 deg latitude ≈ 111 m
    const dist = haversineMeters([-80.65, -4.84], [-80.65, -4.841]);
    expect(dist).toBeGreaterThan(100);
    expect(dist).toBeLessThan(125);

    expect(formatProximityLabel(45)).toBe('En parcela (45 m)');
    expect(formatProximityLabel(320)).toBe('A 320 m de la parcela');
    expect(formatProximityLabel(1450)).toBe('A 1,5 km de la parcela');
    expect(formatProximityLabel(null)).toBeNull();
  });

  it('formats browser storage quota in MB cleanly', () => {
    expect(formatStorageQuota(12 * 1024 * 1024, 500 * 1024 * 1024)).toBe(
      '12 MB / 500 MB locales',
    );
    expect(formatStorageQuota(undefined, undefined)).toBeNull();
  });
});
