import type {
  Inspection,
  Parcel,
  ReviewRecord,
  SpatialRadar,
} from '../../../../packages/contracts/src/schemas.ts';
import { computeAssociationMetrics } from './analytics.ts';
import { orderedVisits } from './visits.ts';

export interface ExecutiveParcelRow {
  parcelId: string;
  parcelName: string;
  producerName: string;
  crop: string;
  hectares: number;
  visitCount: number;
  latestObservedAt: string | null;
  latestRatio: number | null;
  plantsAffected: number | null;
  plantsObserved: number | null;
  deltaRatio: number | null;
  inSpatialCluster: boolean;
}

export interface ExecutiveReportModel {
  generatedAt: string;
  totalParcels: number;
  coveredParcels: number;
  coverageRatio: number;
  totalHectares: number;
  pendingReviews: number;
  reviewedCount: number;
  averageIncidence: number | null;
  openFollowUps: number;
  resolvedFollowUps: number;
  clusterCount: number;
  rows: ExecutiveParcelRow[];
}

export function buildExecutiveReport(
  parcels: Parcel[],
  inspections: Inspection[],
  reviews: ReviewRecord[],
  radar: SpatialRadar | null,
  generatedAt = new Date().toISOString(),
): ExecutiveReportModel {
  const metrics = computeAssociationMetrics(parcels, inspections);
  const nonDrafts = inspections.filter((i) => i.status !== 'draft');
  const followUps = reviews.filter((r) => r.followUp);
  const openFollowUps = followUps.filter(
    (r) => r.followUpStatus !== 'resolved',
  ).length;
  const resolvedFollowUps = followUps.filter(
    (r) => r.followUpStatus === 'resolved',
  ).length;

  const clusteredIds = new Set(
    (radar?.clusters ?? []).flatMap((cluster) => cluster.parcelIds),
  );
  const deltaByParcel = new Map(
    (radar?.acceleratingParcels ?? []).map((item) => [
      item.parcelId,
      item.delta,
    ]),
  );

  const rows: ExecutiveParcelRow[] = parcels.map((parcel) => {
    const visits = orderedVisits(nonDrafts, parcel.id);
    const latest = visits[0] ?? null;
    return {
      parcelId: parcel.id,
      parcelName: parcel.name,
      producerName: parcel.producerName,
      crop: parcel.crop,
      hectares: parcel.hectares,
      visitCount: visits.length,
      latestObservedAt: latest?.observedAt ?? null,
      latestRatio: latest?.ratio ?? null,
      plantsAffected: latest?.plantsAffected ?? null,
      plantsObserved: latest?.plantsObserved ?? null,
      deltaRatio: deltaByParcel.get(parcel.id) ?? null,
      inSpatialCluster: clusteredIds.has(parcel.id),
    };
  });

  rows.sort((a, b) => {
    const ra = a.latestRatio ?? -1;
    const rb = b.latestRatio ?? -1;
    if (rb !== ra) return rb - ra;
    return a.parcelName.localeCompare(b.parcelName, 'es');
  });

  return {
    generatedAt,
    totalParcels: metrics.totalParcels,
    coveredParcels: metrics.coveredParcels,
    coverageRatio: metrics.coverageRatio,
    totalHectares: metrics.totalHectares,
    pendingReviews: metrics.pendingReviewCount,
    reviewedCount: metrics.reviewedCount,
    averageIncidence: metrics.averageIncidence,
    openFollowUps,
    resolvedFollowUps,
    clusterCount: radar?.clusters.length ?? 0,
    rows,
  };
}
