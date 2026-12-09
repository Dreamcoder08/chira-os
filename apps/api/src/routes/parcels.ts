import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { PostgresInspectionRepository } from '../../../../packages/data/src/inspection-repository.ts';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';
import {
  updateParcel,
  validateBoundary,
} from '../../../../packages/domain/src/parcel.ts';
import type { Parcel } from '../../../../packages/domain/src/ports.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import { coordinator, parcelProjection, type ApiContext } from './context.ts';
import {
  applyPaginationHeaders,
  decodeCursor,
  parseLimit,
} from './pagination.ts';

interface ParcelListQuery {
  limit?: string;
  cursor?: string;
  q?: string;
}

export function registerParcelRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get<{ Querystring: ParcelListQuery }>(
    '/api/v1/parcels',
    { schema: { response: { 200: Type.Array(S.ParcelSchema) } } },
    async (request, reply) => {
      const limit = parseLimit(request.query.limit);
      const cursor = request.query.cursor
        ? decodeCursor(request.query.cursor)
        : null;
      const search = request.query.q?.trim() ?? '';

      const rows = await ctx.scoped(request, async (client) => {
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (search) {
          params.push(`%${search}%`);
          const idx = params.length;
          conditions.push(
            `(name ILIKE $${idx} OR producer_name ILIKE $${idx} OR crop ILIKE $${idx})`,
          );
        }
        if (cursor) {
          params.push(cursor.sort, cursor.id);
          const sortIdx = params.length - 1;
          const idIdx = params.length;
          conditions.push(`(name, id) > ($${sortIdx}, $${idIdx}::uuid)`);
        }

        params.push(limit + 1);
        const where = conditions.length
          ? `WHERE ${conditions.join(' AND ')}`
          : '';
        return (
          await client.query<Parcel>(
            `SELECT ${parcelProjection} FROM parcels ${where} ORDER BY name ASC, id ASC LIMIT $${params.length}`,
            params,
          )
        ).rows;
      });

      return applyPaginationHeaders(reply, rows, limit, (parcel) => ({
        sort: parcel.name,
        id: parcel.id,
      }));
    },
  );

  app.post<{ Body: S.CreateParcelInput }>(
    '/api/v1/parcels',
    {
      schema: { body: S.CreateParcelSchema, response: { 201: S.ParcelSchema } },
    },
    async (request, reply) => {
      const result = await ctx.scoped(request, async (client, principal) => {
        const b = request.body;
        validateBoundary(b.boundary ?? null);
        const assignedTo =
          principal.role === 'coordinator' && b.assignedTo
            ? b.assignedTo.trim()
            : principal.userId;
        const id = crypto.randomUUID();
        const boundaryJson = b.boundary ? JSON.stringify(b.boundary) : null;
        await client.query(
          `INSERT INTO parcels(id,association_id,name,producer_name,crop,hectares,location,boundary,assigned_to)
           VALUES($1,$2,$3,$4,$5,$6,ST_SetSRID(ST_MakePoint($7,$8),4326),CASE WHEN $9::text IS NULL THEN NULL ELSE ST_SetSRID(ST_GeomFromGeoJSON($9),4326) END,$10)`,
          [
            id,
            principal.associationId,
            b.name.trim(),
            b.producerName.trim(),
            b.crop.trim(),
            b.hectares,
            ...b.location.coordinates,
            boundaryJson,
            assignedTo,
          ],
        );
        await new PostgresInspectionRepository(client, principal).audit(
          'parcel.created',
          id,
        );
        return {
          id,
          name: b.name.trim(),
          producerName: b.producerName.trim(),
          crop: b.crop.trim(),
          hectares: b.hectares,
          location: b.location,
          boundary: b.boundary ?? null,
          assignedTo,
        };
      });
      return reply.code(201).send(result);
    },
  );

  app.patch<{ Params: { id: string }; Body: S.UpdateParcelInput }>(
    '/api/v1/parcels/:id',
    {
      schema: {
        params: S.IdParams,
        body: S.UpdateParcelSchema,
        response: { 200: S.ParcelSchema },
      },
    },
    async (request) => {
      let tenantId = '';
      const updated = await ctx.scoped(request, async (client, principal) => {
        coordinator(principal);
        tenantId = principal.associationId;
        const existing = (
          await client.query<Parcel>(
            `SELECT ${parcelProjection} FROM parcels WHERE id = $1`,
            [request.params.id],
          )
        ).rows[0];
        if (!existing) throw new DomainError('NOT_FOUND', 404);
        const next = updateParcel(existing, request.body, principal.role);
        const boundaryJson = next.boundary
          ? JSON.stringify(next.boundary)
          : null;
        await client.query(
          `UPDATE parcels
           SET name=$1, producer_name=$2, crop=$3, hectares=$4,
               location=ST_SetSRID(ST_MakePoint($5,$6),4326),
               boundary=CASE WHEN $7::text IS NULL THEN NULL ELSE ST_SetSRID(ST_GeomFromGeoJSON($7),4326) END,
               assigned_to=$8
           WHERE id=$9`,
          [
            next.name,
            next.producerName,
            next.crop,
            next.hectares,
            ...next.location.coordinates,
            boundaryJson,
            next.assignedTo,
            next.id,
          ],
        );
        await new PostgresInspectionRepository(client, principal).audit(
          'parcel.updated',
          next.id,
        );
        return next;
      });
      ctx.events.publish(tenantId, {
        type: 'parcel.updated',
        entityId: updated.id,
        at: new Date().toISOString(),
      });
      return updated;
    },
  );
}
