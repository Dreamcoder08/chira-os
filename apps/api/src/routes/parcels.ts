import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { PostgresInspectionRepository } from '../../../../packages/data/src/inspection-repository.ts';
import type { Parcel } from '../../../../packages/domain/src/ports.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import { parcelProjection, type ApiContext } from './context.ts';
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
        const id = crypto.randomUUID();
        await client.query(
          'INSERT INTO parcels(id,association_id,name,producer_name,crop,hectares,location,assigned_to) VALUES($1,$2,$3,$4,$5,$6,ST_SetSRID(ST_MakePoint($7,$8),4326),$9)',
          [
            id,
            principal.associationId,
            b.name.trim(),
            b.producerName.trim(),
            b.crop.trim(),
            b.hectares,
            ...b.location.coordinates,
            principal.userId,
          ],
        );
        await new PostgresInspectionRepository(client, principal).audit(
          'parcel.created',
          id,
        );
        return { ...b, id, assignedTo: principal.userId };
      });
      return reply.code(201).send(result);
    },
  );
}
