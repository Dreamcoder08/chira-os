import type { FastifyInstance } from 'fastify';
import {
  computeAcceleration,
  groupSpatialClusters,
} from '../../../../packages/domain/src/spatial-radar.ts';
import * as S from '../../../../packages/contracts/src/schemas.ts';
import { coordinator, type ApiContext } from './context.ts';

interface RadarQuery {
  radiusMeters?: string;
}

export function registerRadarRoutes(
  app: FastifyInstance,
  ctx: ApiContext,
): void {
  app.get<{ Querystring: RadarQuery }>(
    '/api/v1/radar',
    { schema: { response: { 200: S.SpatialRadarSchema } } },
    async (request) => {
      const parsed = Number(request.query.radiusMeters ?? 500);
      const radiusMeters =
        Number.isFinite(parsed) && parsed >= 50 && parsed <= 5000
          ? Math.round(parsed)
          : 500;

      return ctx.scoped(request, async (client, principal) => {
        coordinator(principal);

        const visitsRes = await client.query<{
          parcelId: string;
          ratio: number;
          observedAt: string;
        }>(
          `WITH ranked AS (
             SELECT parcel_id AS "parcelId",
                    (plants_affected::float / plants_observed::float) AS ratio,
                    to_char(observed_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "observedAt",
                    ROW_NUMBER() OVER (PARTITION BY parcel_id ORDER BY observed_at DESC, id DESC) AS rn
             FROM inspections
             WHERE status <> 'draft'
               AND plants_observed IS NOT NULL
               AND plants_observed > 0
               AND plants_affected IS NOT NULL
           )
           SELECT "parcelId", ratio, "observedAt"
           FROM ranked
           WHERE rn <= 2
           ORDER BY "parcelId", rn ASC`,
        );

        const byParcel = new Map<
          string,
          { ratio: number; observedAt: string }[]
        >();
        for (const row of visitsRes.rows) {
          if (!byParcel.has(row.parcelId)) byParcel.set(row.parcelId, []);
          byParcel
            .get(row.parcelId)!
            .push({ ratio: Number(row.ratio), observedAt: row.observedAt });
        }

        const acceleratingParcels: S.SpatialRadar['acceleratingParcels'] = [];
        for (const [parcelId, samples] of byParcel) {
          const accel = computeAcceleration(samples);
          if (accel?.accelerating) {
            acceleratingParcels.push({
              parcelId,
              latestRatio: accel.latestRatio,
              previousRatio: accel.previousRatio,
              delta: accel.delta,
            });
          }
        }
        acceleratingParcels.sort((a, b) => b.delta - a.delta);

        const pairsRes = await client.query<{
          parcelA: string;
          parcelB: string;
          distanceMeters: number;
        }>(
          `WITH latest AS (
             SELECT DISTINCT ON (parcel_id)
                    parcel_id,
                    (plants_affected::float / plants_observed::float) AS ratio
             FROM inspections
             WHERE status <> 'draft'
               AND plants_observed IS NOT NULL
               AND plants_observed > 0
               AND plants_affected IS NOT NULL
             ORDER BY parcel_id, observed_at DESC, id DESC
           ),
           elevated AS (
             SELECT p.id, p.location
             FROM parcels p
             JOIN latest l ON l.parcel_id = p.id
             WHERE l.ratio >= 0.05
           )
           SELECT a.id AS "parcelA",
                  b.id AS "parcelB",
                  ST_Distance(a.location::geography, b.location::geography) AS "distanceMeters"
           FROM elevated a
           JOIN elevated b ON a.id < b.id
           WHERE ST_DWithin(a.location::geography, b.location::geography, $1)`,
          [radiusMeters],
        );

        const clusters = groupSpatialClusters(
          pairsRes.rows.map((r) => ({
            parcelA: r.parcelA,
            parcelB: r.parcelB,
            distanceMeters: Number(r.distanceMeters),
          })),
        );

        return { radiusMeters, clusters, acceleratingParcels };
      });
    },
  );
}
