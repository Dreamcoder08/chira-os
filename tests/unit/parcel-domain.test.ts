import { describe, expect, it } from 'vitest';
import {
  polygonAreaHectares,
  updateParcel,
  validateBoundary,
  type Polygon,
} from '../../packages/domain/src/parcel.ts';
import { DomainError } from '../../packages/domain/src/guardian.ts';
import type { Parcel } from '../../packages/domain/src/ports.ts';

const VALID_SQUARE: Polygon = {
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
};

const BASE_PARCEL: Parcel = {
  id: '11111111-1111-4111-8111-111111111111',
  name: 'Parcela Norte',
  producerName: 'Rosa Querevalú',
  crop: 'Banano orgánico',
  hectares: 2.5,
  location: { type: 'Point', coordinates: [-80.65, -4.84] },
  boundary: null,
  assignedTo: 'tech-1',
};

describe('parcel domain rules (polygons and updates)', () => {
  it('validates a closed non-degenerate polygon and estimates area in hectares', () => {
    expect(() => validateBoundary(VALID_SQUARE)).not.toThrow();
    const ha = polygonAreaHectares(VALID_SQUARE);
    // ~111m x 111m near equator ≈ 1.23 ha
    expect(ha).toBeGreaterThan(1.0);
    expect(ha).toBeLessThan(1.5);
  });

  it('rejects unclosed, tiny, or out-of-bounds polygons', () => {
    const unclosed: Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [-80.65, -4.84],
          [-80.649, -4.84],
          [-80.649, -4.841],
          [-80.65, -4.841],
        ],
      ],
    };
    const degenerate: Polygon = {
      type: 'Polygon',
      coordinates: [
        [
          [-80.65, -4.84],
          [-80.65, -4.84],
          [-80.65, -4.84],
          [-80.65, -4.84],
        ],
      ],
    };
    expect(() => validateBoundary(unclosed)).toThrow(DomainError);
    expect(() => validateBoundary(degenerate)).toThrow(DomainError);
  });

  it('allows only coordinators to update and reassign a parcel', () => {
    expect(() =>
      updateParcel(BASE_PARCEL, { name: 'Editada' }, 'technician'),
    ).toThrow(DomainError);

    const updated = updateParcel(
      BASE_PARCEL,
      {
        name: '  Parcela Norte B  ',
        assignedTo: 'tech-2',
        boundary: VALID_SQUARE,
      },
      'coordinator',
    );
    expect(updated.name).toBe('Parcela Norte B');
    expect(updated.assignedTo).toBe('tech-2');
    expect(updated.boundary).toEqual(VALID_SQUARE);
    expect(updated.id).toBe(BASE_PARCEL.id);
  });
});
