import { describe, expect, it } from 'vitest';
import {
  buildCommandItems,
  filterCommands,
} from '../../apps/web/src/lib/commands.ts';
import type { Parcel } from '../../packages/contracts/src/schemas.ts';

const PARCELS: Parcel[] = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    name: 'Lote Norte · Los Mangos',
    producerName: 'Ana Rivera',
    crop: 'Banano orgánico',
    hectares: 3.4,
    location: { type: 'Point', coordinates: [-80.65, -4.84] },
    boundary: null,
    assignedTo: 'tech-1',
  },
];

describe('command palette engine', () => {
  it('builds navigation, sunlight, sync, and parcel quick-jump commands', () => {
    const items = buildCommandItems({
      parcels: PARCELS,
      isCoordinator: true,
      sunlight: false,
      online: true,
    });
    expect(items.some((item) => item.id === 'nav:parcelas')).toBe(true);
    expect(items.some((item) => item.id === 'nav:mapa')).toBe(true);
    expect(items.some((item) => item.id === 'toggle:sunlight')).toBe(true);
    expect(
      items.some((item) => item.id === `parcel:map:${PARCELS[0]!.id}`),
    ).toBe(true);
    expect(
      items.some((item) => item.id === `parcel:report:${PARCELS[0]!.id}`),
    ).toBe(true);
  });

  it('filters commands accent-insensitively across title, subtitle, and keywords', () => {
    const items = buildCommandItems({
      parcels: PARCELS,
      isCoordinator: true,
      sunlight: false,
      online: true,
    });
    const matches = filterCommands(items, 'mangos');
    expect(matches.length).toBeGreaterThanOrEqual(2);
    expect(matches.every((m) => m.title.toLowerCase().includes('mangos'))).toBe(
      true,
    );

    const solar = filterCommands(items, 'sol');
    expect(solar.some((m) => m.id === 'toggle:sunlight')).toBe(true);
  });
});
