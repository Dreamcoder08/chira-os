import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { idempotent } from '../../../../packages/data/src/idempotency.ts';
import { PostgresInspectionRepository } from '../../../../packages/data/src/inspection-repository.ts';
import { InspectionService } from '../../../../packages/domain/src/inspection-service.ts';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';
import {
  transitionFollowUp,
  type FollowUpStatus,
} from '../../../../packages/domain/src/follow-up.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import {
  coordinator,
  inspectionProjection,
  uuid,
  withSampling,
  type ApiContext,
  type InspectionRow,
} from './context.ts';
import {
  applyPaginationHeaders,
  decodeCursor,
  parseLimit,
} from './pagination.ts';

interface InspectionListQuery {
  limit?: string;
  cursor?: string;
  status?: string;
  parcelId?: string;
  q?: string;
}

interface ReviewListQuery {
  limit?: string;
  cursor?: string;
}

const VALID_STATUSES = new Set(['draft', 'submitted', 'reviewed']);

export function registerInspectionRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get<{ Querystring: InspectionListQuery }>(
    '/api/v1/inspections',
    { schema: { response: { 200: Type.Array(S.InspectionSchema) } } },
    async (request, reply) => {
      const limit = parseLimit(request.query.limit);
      const cursor = request.query.cursor
        ? decodeCursor(request.query.cursor)
        : null;
      const status = request.query.status?.trim();
      const parcelId = request.query.parcelId?.trim();
      const search = request.query.q?.trim() ?? '';

      if (status && !VALID_STATUSES.has(status)) {
        throw new DomainError('INVALID_STATUS', 400);
      }
      if (parcelId && !uuid(parcelId)) {
        throw new DomainError('INVALID_PARCEL_ID', 400);
      }

      const rows = await ctx.scoped(request, async (client) => {
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (status) {
          params.push(status);
          conditions.push(`status = $${params.length}`);
        }
        if (parcelId) {
          params.push(parcelId);
          conditions.push(`parcel_id = $${params.length}::uuid`);
        }
        if (search) {
          params.push(`%${search}%`);
          conditions.push(`notes ILIKE $${params.length}`);
        }
        if (cursor) {
          params.push(cursor.sort, cursor.id);
          const sortIdx = params.length - 1;
          const idIdx = params.length;
          conditions.push(
            `(updated_at, id) < ($${sortIdx}::timestamptz, $${idIdx}::uuid)`,
          );
        }

        params.push(limit + 1);
        const where = conditions.length
          ? `WHERE ${conditions.join(' AND ')}`
          : '';
        return (
          await client.query<InspectionRow>(
            `SELECT ${inspectionProjection}, to_char(updated_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "updatedAtIso" FROM inspections ${where} ORDER BY updated_at DESC, id DESC LIMIT $${params.length}`,
            params,
          )
        ).rows;
      });

      const page = applyPaginationHeaders(reply, rows, limit, (row) => ({
        sort: row.updatedAtIso ?? row.observedAt,
        id: row.id,
      }));
      return page.map(withSampling);
    },
  );

  app.put<{ Params: { id: string }; Body: S.EditInspectionInput }>(
    '/api/v1/inspections/:id',
    {
      schema: {
        params: S.IdParams,
        body: S.EditInspectionSchema,
        response: { 200: S.InspectionSchema },
      },
    },
    async (request) =>
      ctx.scoped(request, async (client, principal) => {
        const b = request.body;
        if (b.authorId !== principal.userId)
          throw new DomainError('AUTHOR_SESSION_MISMATCH', 403);
        if (
          !(
            await client.query('SELECT 1 FROM parcels WHERE id=$1', [
              b.parcelId,
            ])
          ).rowCount
        )
          throw new DomainError('NOT_FOUND', 404);
        return idempotent(
          client,
          principal,
          b.operationId,
          [request.params.id, 'edit', b],
          () =>
            new InspectionService(
              new PostgresInspectionRepository(client, principal),
              principal,
            ).edit(
              {
                ...b,
                id: request.params.id,
                authorId: principal.userId,
                status: 'draft',
                version: b.expectedVersion,
                sampling: b.sampling ?? null,
              },
              b.expectedVersion,
            ),
        );
      }),
  );

  app.post<{ Params: { id: string }; Body: S.OperationInput }>(
    '/api/v1/inspections/:id/submit',
    {
      schema: {
        params: S.IdParams,
        body: S.OperationSchema,
        response: { 200: S.InspectionSchema },
      },
    },
    async (request) => {
      let tenantId = '';
      const result = await ctx.scoped(request, async (client, principal) => {
        tenantId = principal.associationId;
        return idempotent(
          client,
          principal,
          request.body.operationId,
          [request.params.id, 'submit', request.body],
          () =>
            new InspectionService(
              new PostgresInspectionRepository(client, principal),
              principal,
            ).submit(request.params.id, request.body.expectedVersion),
        );
      });
      ctx.events.publish(tenantId, {
        type: 'inspection.submitted',
        entityId: request.params.id,
        at: new Date().toISOString(),
      });
      return result;
    },
  );

  app.post<{ Params: { id: string }; Body: S.ReviewInput }>(
    '/api/v1/inspections/:id/reviews',
    {
      schema: {
        params: S.IdParams,
        body: S.ReviewSchema,
        response: { 200: S.InspectionSchema },
      },
    },
    async (request) => {
      let tenantId = '';
      const result = await ctx.scoped(request, async (client, principal) => {
        coordinator(principal);
        tenantId = principal.associationId;
        return idempotent(
          client,
          principal,
          request.body.operationId,
          [request.params.id, 'review', request.body],
          () =>
            new InspectionService(
              new PostgresInspectionRepository(client, principal),
              principal,
            ).review(
              request.params.id,
              request.body.expectedVersion,
              request.body.notes,
              request.body.followUp,
            ),
        );
      });
      ctx.events.publish(tenantId, {
        type: 'inspection.reviewed',
        entityId: request.params.id,
        at: new Date().toISOString(),
      });
      return result;
    },
  );

  app.get<{ Querystring: ReviewListQuery }>(
    '/api/v1/reviews',
    async (request, reply) => {
      const limit = parseLimit(request.query.limit);
      const cursor = request.query.cursor
        ? decodeCursor(request.query.cursor)
        : null;

      const rows = await ctx.scoped(request, async (client) => {
        const params: unknown[] = [];
        let where = '';
        if (cursor) {
          params.push(cursor.sort, cursor.id);
          where = `WHERE (created_at, inspection_id) < ($1::timestamptz, $2::uuid)`;
        }
        params.push(limit + 1);
        return (
          await client.query<S.ReviewRecord & { createdAtIso: string }>(
            `SELECT inspection_id AS "inspectionId",notes,follow_up AS "followUp",
                    follow_up_status AS "followUpStatus",follow_up_notes AS "followUpNotes",
                    CASE WHEN resolved_at IS NULL THEN NULL ELSE to_char(resolved_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS "resolvedAt",
                    to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
                    to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAtIso"
             FROM reviews ${where} ORDER BY created_at DESC, inspection_id DESC LIMIT $${params.length}`,
            params,
          )
        ).rows;
      });

      const page = applyPaginationHeaders(reply, rows, limit, (row) => ({
        sort: row.createdAtIso,
        id: row.inspectionId,
      }));
      return page.map(({ createdAtIso, ...rest }) => {
        void createdAtIso;
        return rest;
      });
    },
  );

  app.patch<{ Params: { id: string }; Body: S.UpdateFollowUpInput }>(
    '/api/v1/reviews/:id/follow-up',
    {
      schema: {
        params: S.IdParams,
        body: S.UpdateFollowUpSchema,
        response: { 200: S.ReviewRecordSchema },
      },
    },
    async (request) => {
      let tenantId = '';
      const result = await ctx.scoped(request, async (client, principal) => {
        coordinator(principal);
        tenantId = principal.associationId;
        const existing = (
          await client.query<{
            inspectionId: string;
            notes: string;
            followUp: boolean;
            followUpStatus: FollowUpStatus;
            followUpNotes: string | null;
          }>(
            `SELECT inspection_id AS "inspectionId", notes, follow_up AS "followUp",
                    follow_up_status AS "followUpStatus", follow_up_notes AS "followUpNotes"
             FROM reviews WHERE inspection_id = $1`,
            [request.params.id],
          )
        ).rows[0];
        if (!existing || !existing.followUp) {
          throw new DomainError('NOT_FOUND', 404);
        }
        const next = transitionFollowUp(
          existing.followUpStatus,
          request.body.status,
          principal.role,
          request.body.notes ?? existing.followUpNotes,
        );
        const updated = (
          await client.query<S.ReviewRecord>(
            `UPDATE reviews
             SET follow_up_status = $1,
                 follow_up_notes = $2,
                 resolved_at = CASE WHEN $3 THEN now() ELSE resolved_at END
             WHERE inspection_id = $4
             RETURNING inspection_id AS "inspectionId", notes, follow_up AS "followUp",
                       follow_up_status AS "followUpStatus", follow_up_notes AS "followUpNotes",
                       CASE WHEN resolved_at IS NULL THEN NULL ELSE to_char(resolved_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') END AS "resolvedAt",
                       to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`,
            [next.status, next.notes, next.resolved, request.params.id],
          )
        ).rows[0]!;
        await new PostgresInspectionRepository(client, principal).audit(
          next.resolved ? 'follow_up.resolved' : 'follow_up.updated',
          request.params.id,
        );
        return updated;
      });
      ctx.events.publish(tenantId, {
        type: 'follow_up.updated',
        entityId: request.params.id,
        at: new Date().toISOString(),
      });
      return result;
    },
  );
}
