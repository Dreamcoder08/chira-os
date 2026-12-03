import { describe, expect, it } from 'vitest';
import { buildExecutiveReport } from '../../apps/web/src/lib/executive-report.ts';
import type {
  Inspection,
  Parcel,
  ReviewRecord,
} from '../../packages/contracts/src/schemas.ts';

const PARCELS: Parcel[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Lote Norte',
    producerName: 'Ana Rivera',
    crop: 'Banano orgánico',
    hectares: 3.5,
    location: { type: 'Point', coordinates: [-80.65, -4.84] },
    boundary: null,
    assignedTo: 't1',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    name: 'Lote Sur',
    producerName: 'Luis Prado',
    crop: 'Banano orgánico',
    hectares: 2.0,
    location: { type: 'Point', coordinates: [-80.66, -4.85] },
    boundary: null,
    assignedTo: 't2',
  },
];

const INSPECTIONS: Inspection[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    parcelId: PARCELS[0]!.id,
    authorId: 't1',
    notes: 'Muestreo alto',
    biosecurity: true,
    photoIds: [],
    sampling: { plantsObserved: 40, plantsAffected: 8 },
    status: 'submitted',
    version: 2,
    observedAt: '2026-12-01T10:00:00.000Z',
  },
];

const REVIEWS: ReviewRecord[] = [
  {
    inspectionId: INSPECTIONS[0]!.id,
    notes: 'Seguimiento semanal',
    followUp: true,
    followUpStatus: 'open',
    followUpNotes: null,
    resolvedAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
  },
];

describe('executive multi-parcel report derivation', () => {
  it('orders parcels by highest observed incidence and aggregates follow-up totals', () => {
    const report = buildExecutiveReport(
      PARCELS,
      INSPECTIONS,
      REVIEWS,
      null,
      '2026-12-02T12:00:00.000Z',
    );
    expect(report.totalParcels).toBe(2);
    expect(report.coveredParcels).toBe(1);
    expect(report.openFollowUps).toBe(1);
    expect(report.resolvedFollowUps).toBe(0);
    expect(report.rows[0]?.parcelId).toBe(PARCELS[0]!.id);
    expect(report.rows[0]?.latestRatio).toBeCloseTo(0.2);
    expect(report.rows[1]?.latestRatio).toBeNull();
  });
});
