import type { FastifyRequest } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';
import type {
  PhotoStorage,
  Principal,
} from '../../../../packages/domain/src/ports.ts';
import type * as S from '../../../../packages/contracts/src/schemas.ts';
import type { TenantEventBus } from './events-bus.ts';

export const parcelProjection = `id,name,producer_name AS "producerName",crop,hectares::float,ST_AsGeoJSON(location)::json AS location,ST_AsGeoJSON(boundary)::json AS boundary,assigned_to AS "assignedTo"`;

export const inspectionProjection = `id,parcel_id AS "parcelId",author_id AS "authorId",notes,biosecurity,photo_ids AS "photoIds",plants_observed AS "plantsObserved",plants_affected AS "plantsAffected",status,version,to_char(observed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "observedAt"`;

export type InspectionRow = Omit<S.Inspection, 'sampling'> & {
  plantsObserved: number | null;
  plantsAffected: number | null;
  updatedAtIso?: string;
};

// Rows written before sampling existed come back with both columns null and
// must keep reading as "not measured" instead of a zero count.
export function withSampling(row: InspectionRow): S.Inspection {
  const { plantsObserved, plantsAffected, updatedAtIso, ...rest } = row;
  void updatedAtIso;
  return {
    ...rest,
    sampling:
      plantsObserved === null || plantsAffected === null
        ? null
        : { plantsObserved, plantsAffected },
  };
}

export function webHeaders(request: FastifyRequest): Headers {
  const headers = new Headers();
  for (const [name, value] of Object.entries(request.headers))
    if (value !== undefined)
      headers.set(name, Array.isArray(value) ? value.join(', ') : value);
  return headers;
}

export function coordinator(principal: Principal): void {
  if (principal.role !== 'coordinator') throw new DomainError('FORBIDDEN', 403);
}

export function uuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
  );
}

export interface ApiContext {
  pool: Pool;
  storage: PhotoStorage;
  events: TenantEventBus;
  scoped: <T>(
    request: FastifyRequest,
    action: (client: PoolClient, principal: Principal) => Promise<T>,
  ) => Promise<T>;
}
