import { describe, expect, it } from 'vitest';
import {
  VIEW,
  formatLocation,
  parseLocation,
} from '../../apps/web/src/lib/router.ts';

const PARCEL_ID = '11111111-1111-4111-8111-111111111111';

describe('workspace URL router', () => {
  it('parses canonical workspace paths and deep links', () => {
    expect(parseLocation('/parcelas', '', '')).toEqual({
      view: VIEW.PARCELAS,
      parcelId: null,
    });
    expect(parseLocation('/inspecciones', '', '')).toEqual({
      view: VIEW.INSPECCIONES,
      parcelId: null,
    });
    expect(parseLocation('/mapa', `?parcela=${PARCEL_ID}`, '')).toEqual({
      view: VIEW.MAPA,
      parcelId: PARCEL_ID,
    });
    expect(parseLocation(`/parcelas/${PARCEL_ID}/reporte`, '', '')).toEqual({
      view: VIEW.REPORTE,
      parcelId: PARCEL_ID,
    });
  });

  it('preserves compatibility with legacy hash navigation', () => {
    expect(parseLocation('/', '', '#mapa')).toEqual({
      view: VIEW.MAPA,
      parcelId: null,
    });
    expect(parseLocation('/', '', '#inspecciones')).toEqual({
      view: VIEW.INSPECCIONES,
      parcelId: null,
    });
    expect(parseLocation('/', '', '#parcelas')).toEqual({
      view: VIEW.PARCELAS,
      parcelId: null,
    });
  });

  it('returns null on root path without hash so role default applies', () => {
    expect(parseLocation('/', '', '')).toBeNull();
    expect(parseLocation('/unknown-path', '', '')).toBeNull();
  });

  it('formats canonical paths for history pushState', () => {
    expect(formatLocation({ view: VIEW.PARCELAS, parcelId: null })).toBe(
      '/parcelas',
    );
    expect(formatLocation({ view: VIEW.INSPECCIONES, parcelId: null })).toBe(
      '/inspecciones',
    );
    expect(formatLocation({ view: VIEW.MAPA, parcelId: null })).toBe('/mapa');
    expect(formatLocation({ view: VIEW.MAPA, parcelId: PARCEL_ID })).toBe(
      `/mapa?parcela=${PARCEL_ID}`,
    );
    expect(formatLocation({ view: VIEW.REPORTE, parcelId: PARCEL_ID })).toBe(
      `/parcelas/${PARCEL_ID}/reporte`,
    );
  });
});
