import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import { coordinator, uuid, type ApiContext } from './context.ts';
import {
  applyPaginationHeaders,
  decodeCursor,
  parseLimit,
} from './pagination.ts';

interface AuditListQuery {
  limit?: string;
  cursor?: string;
  entityId?: string;
}

export function registerAuditRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get<{ Querystring: AuditListQuery }>(
    '/api/v1/audit',
    { schema: { response: { 200: Type.Array(S.AuditEventSchema) } } },
    async (request, reply) => {
      const limit = parseLimit(request.query.limit, 200);
      const cursor = request.query.cursor
        ? decodeCursor(request.query.cursor)
        : null;
      const entityId = request.query.entityId?.trim();
      if (entityId && !uuid(entityId)) {
        throw new DomainError('INVALID_ENTITY_ID', 400);
      }

      const rows = await ctx.scoped(request, async (client, principal) => {
        coordinator(principal);
        const conditions: string[] = [];
        const params: unknown[] = [];

        if (entityId) {
          params.push(entityId);
          conditions.push(`entity_id = $${params.length}::uuid`);
        }
        if (cursor) {
          params.push(cursor.sort, cursor.id);
          const sortIdx = params.length - 1;
          const idIdx = params.length;
          conditions.push(
            `(created_at, id) < ($${sortIdx}::timestamptz, $${idIdx}::uuid)`,
          );
        }

        params.push(limit + 1);
        const where = conditions.length
          ? `WHERE ${conditions.join(' AND ')}`
          : '';
        return (
          await client.query<S.AuditEvent & { createdAtIso: string }>(
            `SELECT id, actor_id AS "actorId", action, entity_id AS "entityId",
                    to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt",
                    to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS "createdAtIso"
             FROM audit_events ${where}
             ORDER BY created_at DESC, id DESC
             LIMIT $${params.length}`,
            params,
          )
        ).rows;
      });

      const page = applyPaginationHeaders(reply, rows, limit, (row) => ({
        sort: row.createdAtIso,
        id: row.id,
      }));
      return page.map(({ createdAtIso, ...rest }) => {
        void createdAtIso;
        return rest;
      });
    },
  );
}
