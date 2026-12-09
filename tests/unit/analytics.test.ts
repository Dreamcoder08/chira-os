import { describe, expect, it } from 'vitest';
import { computeAssociationMetrics } from '../../apps/web/src/lib/analytics.ts';
import type {
  Inspection,
  Parcel,
} from '../../packages/contracts/src/schemas.ts';

const PARCELS: Parcel[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Lote Norte',
    producerName: 'Rosa',
    crop: 'Banano orgánico',
    hectares: 3,
    location: { type: 'Point', coordinates: [-80.65, -4.84] },
    boundary: null,
    assignedTo: 'tech-1',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Lote Sur',
    producerName: 'Luis',
    crop: 'Banano orgánico',
    hectares: 2,
    location: { type: 'Point', coordinates: [-80.66, -4.85] },
    boundary: null,
    assignedTo: 'tech-2',
  },
];

const INSPECTIONS: Inspection[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    parcelId: PARCELS[0]!.id,
    authorId: 'tech-1',
    notes: 'Muestreo inicial',
    biosecurity: true,
    photoIds: [],
    sampling: { plantsObserved: 20, plantsAffected: 4 }, // 20%
    status: 'submitted',
    version: 2,
    observedAt: '2026-10-25T10:00:00.000Z',
  },
  {
    id: '44444444-4444-4444-8444-444444444444',
    parcelId: PARCELS[1]!.id,
    authorId: 'tech-2',
    notes: 'Borrador local',
    biosecurity: true,
    photoIds: [],
    sampling: { plantsObserved: 10, plantsAffected: 10 }, // draft must not count as evidence
    status: 'draft',
    version: 1,
    observedAt: '2026-10-25T11:00:00.000Z',
  },
];

describe('association agronomic analytics', () => {
  it('computes coverage, pending reviews, average incidence, and critical parcels excluding drafts', () => {
    const metrics = computeAssociationMetrics(PARCELS, INSPECTIONS);
    expect(metrics.totalParcels).toBe(2);
    expect(metrics.coveredParcels).toBe(1);
    expect(metrics.coverageRatio).toBe(0.5);
    expect(metrics.totalHectares).toBe(5);
    expect(metrics.pendingReviewCount).toBe(1);
    expect(metrics.reviewedCount).toBe(0);
    expect(metrics.averageIncidence).toBeCloseTo(0.2);
    expect(metrics.criticalParcels).toHaveLength(1);
    expect(metrics.criticalParcels[0]?.parcelId).toBe(PARCELS[0]!.id);
    expect(metrics.criticalParcels[0]?.latestRatio).toBeCloseTo(0.2);
  });
});
