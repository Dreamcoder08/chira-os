import type { FastifyInstance } from 'fastify';
import { PostgresInspectionRepository } from '../../../../packages/data/src/inspection-repository.ts';
import { safeCsvCell } from '../../../../packages/domain/src/guardian.ts';
import type { Parcel } from '../../../../packages/domain/src/ports.ts';
import { coordinator, parcelProjection, type ApiContext } from './context.ts';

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

  app.get('/api/v1/exports/inspections.csv', async (request, reply) => {
    const csv = await ctx.scoped(request, async (client, principal) => {
      coordinator(principal);
      const rows = (
        await client.query(
          'SELECT id,parcel_id,notes,plants_observed,plants_affected,status,observed_at FROM inspections ORDER BY observed_at',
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
  });
}
