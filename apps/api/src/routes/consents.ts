import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { Type } from '@sinclair/typebox';
import { DomainError } from '../../../../packages/domain/src/guardian.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import { uuid, type ApiContext } from './context.ts';

interface ConsentListQuery {
  parcelId?: string;
}

export function registerConsentRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get<{ Querystring: ConsentListQuery }>(
    '/api/v1/consents',
    { schema: { response: { 200: Type.Array(S.ConsentSchema) } } },
    async (request) => {
      const parcelId = request.query.parcelId?.trim();
      if (parcelId && !uuid(parcelId)) {
        throw new DomainError('INVALID_PARCEL_ID', 400);
      }

      return ctx.scoped(request, async (client) => {
        const params: unknown[] = [];
        const where = parcelId
          ? (params.push(parcelId), 'WHERE parcel_id = $1::uuid')
          : '';
        return (
          await client.query<S.Consent>(
            `SELECT id,
                    parcel_id AS "parcelId",
                    producer_name AS "producerName",
                    consent_version AS "consentVersion",
                    recorded_by AS "recordedBy",
                    to_char(accepted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "acceptedAt"
             FROM producer_consents
             ${where}
             ORDER BY accepted_at DESC, id DESC
             LIMIT 200`,
            params,
          )
        ).rows;
      });
    },
  );

  app.post<{ Body: S.CreateConsentInput }>(
    '/api/v1/consents',
    {
      schema: {
        body: S.CreateConsentSchema,
        response: { 201: S.ConsentSchema },
      },
    },
    async (request, reply) => {
      const producerName = request.body.producerName.trim();
      const consentVersion = request.body.consentVersion.trim();
      if (!producerName || !consentVersion) {
        throw new DomainError('INVALID_CONSENT', 400);
      }

      const created = await ctx.scoped(request, async (client, principal) => {
        const parcel = await client.query(
          'SELECT id FROM parcels WHERE id = $1::uuid',
          [request.body.parcelId],
        );
        if (parcel.rowCount === 0) {
          throw new DomainError('PARCEL_NOT_FOUND', 404);
        }

        const id = randomUUID();
        const inserted = (
          await client.query<S.Consent>(
            `INSERT INTO producer_consents
               (id, association_id, parcel_id, producer_name, consent_version, recorded_by)
             VALUES ($1, $2, $3, $4, $5, $6)
             RETURNING id,
                       parcel_id AS "parcelId",
                       producer_name AS "producerName",
                       consent_version AS "consentVersion",
                       recorded_by AS "recordedBy",
                       to_char(accepted_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "acceptedAt"`,
            [
              id,
              principal.associationId,
              request.body.parcelId,
              producerName,
              consentVersion,
              principal.userId,
            ],
          )
        ).rows[0]!;

        await client.query(
          `INSERT INTO audit_events (id, association_id, actor_id, action, entity_id)
           VALUES ($1, $2, $3, 'consent.recorded', $4)`,
          [randomUUID(), principal.associationId, principal.userId, id],
        );

        return { created: inserted, associationId: principal.associationId };
      });

      ctx.events.publish(created.associationId, {
        type: 'consent.recorded',
        entityId: created.created.id,
        at: new Date().toISOString(),
      });

      return reply.code(201).send(created.created);
    },
  );
}
