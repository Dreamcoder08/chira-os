import type {
  Inspection,
  Parcel,
  Polygon,
} from '../../../../packages/contracts/src/schemas.ts';
import { orderedVisits } from './visits.ts';

export const INCIDENCE_BAND = {
  UNMEASURED: 'unmeasured',
  LOW: 'low',
  MODERATE: 'moderate',
  HIGH: 'high',
} as const;

export type IncidenceBand =
  (typeof INCIDENCE_BAND)[keyof typeof INCIDENCE_BAND];

export const INCIDENCE_COLOR: Record<IncidenceBand, string> = {
  [INCIDENCE_BAND.UNMEASURED]: '#64746e',
  [INCIDENCE_BAND.LOW]: '#1f6f4c',
  [INCIDENCE_BAND.MODERATE]: '#d97706',
  [INCIDENCE_BAND.HIGH]: '#b91c1c',
};

export const INCIDENCE_LABEL: Record<IncidenceBand, string> = {
  [INCIDENCE_BAND.UNMEASURED]: 'Sin muestreo',
  [INCIDENCE_BAND.LOW]: '< 5 %',
  [INCIDENCE_BAND.MODERATE]: '5–14 %',
  [INCIDENCE_BAND.HIGH]: '≥ 15 %',
};

export function classifyIncidence(ratio: number | null): IncidenceBand {
  if (ratio === null || !Number.isFinite(ratio)) {
    return INCIDENCE_BAND.UNMEASURED;
  }
  if (ratio >= 0.15) return INCIDENCE_BAND.HIGH;
  if (ratio >= 0.05) return INCIDENCE_BAND.MODERATE;
  return INCIDENCE_BAND.LOW;
}

export interface MapParcelProps {
  id: string;
  name: string;
  band: IncidenceBand;
  color: string;
  hectares: number;
}

export interface ParcelMapFeatureCollections {
  points: {
    type: 'FeatureCollection';
    features: {
      type: 'Feature';
      geometry: { type: 'Point'; coordinates: [number, number] };
      properties: MapParcelProps;
    }[];
  };
  polygons: {
    type: 'FeatureCollection';
    features: {
      type: 'Feature';
      geometry: Polygon;
      properties: MapParcelProps;
    }[];
  };
}

export function parcelMapData(
  parcels: Parcel[],
  inspections: Inspection[],
): ParcelMapFeatureCollections {
  const points: ParcelMapFeatureCollections['points']['features'] = [];
  const polygons: ParcelMapFeatureCollections['polygons']['features'] = [];

  for (const parcel of parcels) {
    const latest = orderedVisits(inspections, parcel.id)[0] ?? null;
    const band = classifyIncidence(latest?.ratio ?? null);
    const props: MapParcelProps = {
      id: parcel.id,
      name: parcel.name,
      band,
      color: INCIDENCE_COLOR[band],
      hectares: parcel.hectares,
    };
    points.push({
      type: 'Feature',
      geometry: {
        type: 'Point',
        coordinates: parcel.location.coordinates as [number, number],
      },
      properties: props,
    });
    if (parcel.boundary) {
      polygons.push({
        type: 'Feature',
        geometry: parcel.boundary,
        properties: props,
      });
    }
  }

  return {
    points: { type: 'FeatureCollection', features: points },
    polygons: { type: 'FeatureCollection', features: polygons },
  };
}

export function buildClosedPolygon(
  vertices: [number, number][],
): Polygon | null {
  if (vertices.length < 3) return null;
  const first = vertices[0]!;
  const last = vertices[vertices.length - 1]!;
  const ring =
    first[0] === last[0] && first[1] === last[1]
      ? [...vertices]
      : [...vertices, first];
  if (ring.length < 4) return null;
  return { type: 'Polygon', coordinates: [ring] };
}

export function estimatePolygonHectares(polygon: Polygon): number {
  const ring = polygon.coordinates[0];
  if (!ring || ring.length < 4) return 0;
  const EARTH_RADIUS_M = 6_371_008.8;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  let total = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const p1 = ring[i]!;
    const p2 = ring[i + 1]!;
    total +=
      (toRad(p2[0]) - toRad(p1[0])) *
      (2 + Math.sin(toRad(p1[1])) + Math.sin(toRad(p2[1])));
  }
  return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2) / 10_000;
}
