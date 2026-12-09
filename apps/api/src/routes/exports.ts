import type { FastifyInstance } from 'fastify';
import { PostgresInspectionRepository } from '../../../../packages/data/src/inspection-repository.ts';
import {
  DomainError,
  safeCsvCell,
} from '../../../../packages/domain/src/guardian.ts';
import type { Parcel } from '../../../../packages/domain/src/ports.ts';
import {
  coordinator,
  parcelProjection,
  uuid,
  type ApiContext,
} from './context.ts';

interface ExportInspectionsQuery {
  status?: string;
  parcelId?: string;
}

const EXPORT_STATUSES = new Set(['draft', 'submitted', 'reviewed']);

export function registerExportRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get('/api/v1/exports/parcels.geojson', async (request) =>
    ctx.scoped(request, async (client, principal) => {
      coordinator(principal);
      const rows = (
        await client.query<Parcel>(
          `SELECT ${parcelProjection} FROM parcels ORDER BY id`,
        )
      ).rows;
      await new PostgresInspectionRepository(client, principal).audit(
        'export.parcels',
        principal.associationId,
      );
      return {
        type: 'FeatureCollection',
        features: rows.map((p) => ({
          type: 'Feature',
          id: p.id,
          geometry: p.boundary ?? p.location,
          properties: {
            name: p.name,
            producerName: p.producerName,
            crop: p.crop,
            hectares: p.hectares,
            hasBoundary: Boolean(p.boundary),
          },
        })),
      };
    }),
  );

  app.get<{ Querystring: ExportInspectionsQuery }>(
    '/api/v1/exports/inspections.csv',
    async (request, reply) => {
      const status = request.query.status?.trim();
      const parcelId = request.query.parcelId?.trim();
      if (status && !EXPORT_STATUSES.has(status)) {
        throw new DomainError('INVALID_STATUS', 400);
      }
      if (parcelId && !uuid(parcelId)) {
        throw new DomainError('INVALID_PARCEL_ID', 400);
      }
      const csv = await ctx.scoped(request, async (client, principal) => {
        coordinator(principal);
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
        const where = conditions.length
          ? `WHERE ${conditions.join(' AND ')}`
          : '';
        const rows = (
          await client.query(
            `SELECT id,parcel_id,notes,plants_observed,plants_affected,status,observed_at FROM inspections ${where} ORDER BY observed_at`,
            params,
          )
        ).rows;
        await new PostgresInspectionRepository(client, principal).audit(
          'export.inspections',
          principal.associationId,
        );
        return [
          'id,parcel_id,notes,plants_observed,plants_affected,status,observed_at',
          ...rows.map((r) =>
            [
              r.id,
              r.parcel_id,
              r.notes,
              r.plants_observed ?? '',
              r.plants_affected ?? '',
              r.status,
              new Date(r.observed_at).toISOString(),
            ]
              .map(safeCsvCell)
              .join(','),
          ),
        ].join('\r\n');
      });
      return reply
        .type('text/csv; charset=utf-8')
        .header('Content-Disposition', 'attachment; filename="inspections.csv"')
        .send(csv);
    },
  );
}
