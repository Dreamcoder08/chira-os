import { describe, expect, it } from 'vitest';
import {
  computeAcceleration,
  groupSpatialClusters,
} from '../../packages/domain/src/spatial-radar.ts';

describe('spatial radar & Δ incidence acceleration domain rules', () => {
  it('detects acceleration when incidence jumps by >= 5 percentage points between visits', () => {
    const accel = computeAcceleration([
      { ratio: 0.18, observedAt: '2026-12-01T10:00:00.000Z' },
      { ratio: 0.06, observedAt: '2026-11-20T10:00:00.000Z' },
    ]);
    expect(accel).toEqual({
      latestRatio: 0.18,
      previousRatio: 0.06,
      delta: 0.12,
      accelerating: true,
    });

    const stable = computeAcceleration([
      { ratio: 0.07, observedAt: '2026-12-01T10:00:00.000Z' },
      { ratio: 0.05, observedAt: '2026-11-20T10:00:00.000Z' },
    ]);
    expect(stable?.accelerating).toBe(false);
    expect(
      computeAcceleration([
        { ratio: 0.2, observedAt: '2026-12-01T10:00:00.000Z' },
      ]),
    ).toBeNull();
  });

  it('groups connected PostGIS neighbor pairs into spatial priority clusters', () => {
    const clusters = groupSpatialClusters([
      { parcelA: 'p1', parcelB: 'p2', distanceMeters: 210 },
      { parcelA: 'p2', parcelB: 'p3', distanceMeters: 340 },
      { parcelA: 'p4', parcelB: 'p5', distanceMeters: 150 },
    ]);
    expect(clusters).toHaveLength(2);
    expect(clusters[0]?.parcelIds.sort()).toEqual(['p1', 'p2', 'p3']);
    expect(clusters[0]?.minDistanceMeters).toBe(210);
    expect(clusters[1]?.parcelIds.sort()).toEqual(['p4', 'p5']);
    expect(clusters[1]?.minDistanceMeters).toBe(150);
  });
});
