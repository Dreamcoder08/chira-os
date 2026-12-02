import { describe, expect, it } from 'vitest';
import {
  INCIDENCE_BAND,
  buildClosedPolygon,
  classifyIncidence,
  parcelMapData,
} from '../../apps/web/src/lib/map-layers.ts';
import type {
  Inspection,
  Parcel,
} from '../../packages/contracts/src/schemas.ts';

const PARCEL_A: Parcel = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Lote Norte',
  producerName: 'Rosa',
  crop: 'Banano orgánico',
  hectares: 3,
  location: { type: 'Point', coordinates: [-80.65, -4.84] },
  boundary: {
    type: 'Polygon',
    coordinates: [
      [
        [-80.65, -4.84],
        [-80.649, -4.84],
        [-80.649, -4.841],
        [-80.65, -4.841],
        [-80.65, -4.84],
      ],
    ],
  },
  assignedTo: 'u1',
};

const PARCEL_B: Parcel = {
  id: '22222222-2222-4222-8222-222222222222',
  name: 'Lote Sur',
  producerName: 'Luis',
  crop: 'Banano orgánico',
  hectares: 2,
  location: { type: 'Point', coordinates: [-80.66, -4.85] },
  boundary: null,
  assignedTo: 'u1',
};

const INSPECTIONS: Inspection[] = [
  {
    id: '33333333-3333-4333-8333-333333333333',
    parcelId: PARCEL_A.id,
    authorId: 'u1',
    notes: 'Muestreo alto',
    biosecurity: true,
    photoIds: [],
    sampling: { plantsObserved: 20, plantsAffected: 4 }, // 20% -> HIGH
    status: 'submitted',
    version: 2,
    observedAt: '2026-10-25T10:00:00.000Z',
  },
];

describe('agronomic map layers helper', () => {
  it('classifies incidence ratios into visual bands without diagnostic claims', () => {
    expect(classifyIncidence(null)).toBe(INCIDENCE_BAND.UNMEASURED);
    expect(classifyIncidence(0.02)).toBe(INCIDENCE_BAND.LOW);
    expect(classifyIncidence(0.08)).toBe(INCIDENCE_BAND.MODERATE);
    expect(classifyIncidence(0.2)).toBe(INCIDENCE_BAND.HIGH);
  });

  it('builds point and polygon feature collections colored by latest submitted visit', () => {
    const data = parcelMapData([PARCEL_A, PARCEL_B], INSPECTIONS);
    expect(data.points.features).toHaveLength(2);
    expect(data.polygons.features).toHaveLength(1);
    expect(data.points.features[0]?.properties.band).toBe(INCIDENCE_BAND.HIGH);
    expect(data.points.features[1]?.properties.band).toBe(
      INCIDENCE_BAND.UNMEASURED,
    );
    expect(data.polygons.features[0]?.properties.id).toBe(PARCEL_A.id);
  });

  it('closes drawn vertices into a valid polygon and rejects fewer than 3 points', () => {
    expect(
      buildClosedPolygon([
        [-80.65, -4.84],
        [-80.649, -4.84],
      ]),
    ).toBeNull();
    const polygon = buildClosedPolygon([
      [-80.65, -4.84],
      [-80.649, -4.84],
      [-80.649, -4.841],
    ]);
    expect(polygon).not.toBeNull();
    expect(polygon?.coordinates[0]).toHaveLength(4);
    expect(polygon?.coordinates[0]?.[0]).toEqual(polygon?.coordinates[0]?.[3]);
  });
});
