import { DomainError, type Role } from './guardian.ts';
import type { Parcel, Point, Polygon, Position } from './ports.ts';

export type { Polygon, Position };

export interface ParcelPatch {
  name?: string;
  producerName?: string;
  crop?: string;
  hectares?: number;
  location?: Point;
  boundary?: Polygon | null;
  assignedTo?: string;
}

function validPosition(position: Position): boolean {
  const [lon, lat] = position;
  return (
    Number.isFinite(lon) &&
    Number.isFinite(lat) &&
    lon >= -180 &&
    lon <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

/**
 * Geodesic ring area approximation (spherical excess on WGS-84 mean radius)
 * returning area in hectares. Server-side PostGIS ST_Area(geography) remains
 * authoritative when stored, while this pure helper gives instant domain/offline checks.
 */
export function polygonAreaHectares(polygon: Polygon): number {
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
  const sqMeters = Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
  return sqMeters / 10_000;
}

export function validateBoundary(boundary: Polygon | null | undefined): void {
  if (boundary === null || boundary === undefined) return;
  if (boundary.type !== 'Polygon' || !Array.isArray(boundary.coordinates)) {
    throw new DomainError('INVALID_BOUNDARY', 422);
  }
  const exterior = boundary.coordinates[0];
  if (!Array.isArray(exterior) || exterior.length < 4) {
    throw new DomainError('INVALID_BOUNDARY', 422);
  }
  for (const ring of boundary.coordinates) {
    if (!Array.isArray(ring) || ring.length < 4) {
      throw new DomainError('INVALID_BOUNDARY', 422);
    }
    for (const pos of ring) {
      if (!Array.isArray(pos) || pos.length !== 2 || !validPosition(pos)) {
        throw new DomainError('INVALID_BOUNDARY', 422);
      }
    }
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) {
      throw new DomainError('INVALID_BOUNDARY', 422);
    }
  }
  if (polygonAreaHectares(boundary) <= 0.0001) {
    throw new DomainError('INVALID_BOUNDARY', 422);
  }
}

export function updateParcel(
  current: Parcel,
  patch: ParcelPatch,
  role: Role,
): Parcel {
  if (role !== 'coordinator') {
    throw new DomainError('FORBIDDEN', 403);
  }
  const name = patch.name !== undefined ? patch.name.trim() : current.name;
  const producerName =
    patch.producerName !== undefined
      ? patch.producerName.trim()
      : current.producerName;
  const crop = patch.crop !== undefined ? patch.crop.trim() : current.crop;
  const hectares =
    patch.hectares !== undefined ? patch.hectares : current.hectares;
  const location =
    patch.location !== undefined ? patch.location : current.location;
  const boundary =
    patch.boundary !== undefined ? patch.boundary : (current.boundary ?? null);
  const assignedTo =
    patch.assignedTo !== undefined
      ? patch.assignedTo.trim()
      : current.assignedTo;

  if (
    !name ||
    name.length > 100 ||
    !producerName ||
    producerName.length > 100 ||
    !crop ||
    crop.length > 100 ||
    !assignedTo ||
    !Number.isFinite(hectares) ||
    hectares <= 0 ||
    hectares > 10000 ||
    !validPosition(location.coordinates)
  ) {
    throw new DomainError('INVALID_PARCEL', 422);
  }
  validateBoundary(boundary);

  return {
    id: current.id,
    name,
    producerName,
    crop,
    hectares,
    location,
    boundary,
    assignedTo,
  };
}
