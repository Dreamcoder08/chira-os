import type {
  Inspection,
  Parcel,
} from '../../../../packages/contracts/src/schemas.ts';
import { orderedVisits } from './visits.ts';

export interface CriticalParcelSummary {
  parcelId: string;
  parcelName: string;
  producerName: string;
  latestRatio: number;
  plantsAffected: number;
  plantsObserved: number;
  observedAt: string;
}

export interface AssociationMetrics {
  totalParcels: number;
  coveredParcels: number;
  coverageRatio: number;
  totalHectares: number;
  pendingReviewCount: number;
  reviewedCount: number;
  measuredVisits: number;
  averageIncidence: number | null;
  criticalParcels: CriticalParcelSummary[];
}

export function computeAssociationMetrics(
  parcels: Parcel[],
  inspections: Inspection[],
): AssociationMetrics {
  const totalParcels = parcels.length;
  const totalHectares = parcels.reduce((sum, p) => sum + p.hectares, 0);
  const nonDrafts = inspections.filter((i) => i.status !== 'draft');
  const pendingReviewCount = nonDrafts.filter(
    (i) => i.status === 'submitted',
  ).length;
  const reviewedCount = nonDrafts.filter((i) => i.status === 'reviewed').length;

  let coveredParcels = 0;
  let incidenceSum = 0;
  let measuredVisits = 0;
  const criticalParcels: CriticalParcelSummary[] = [];

  for (const parcel of parcels) {
    const visits = orderedVisits(nonDrafts, parcel.id);
    if (visits.length > 0) coveredParcels += 1;
    const latest = visits[0];
    if (
      latest &&
      latest.ratio !== null &&
      latest.plantsObserved !== null &&
      latest.plantsAffected !== null
    ) {
      incidenceSum += latest.ratio;
      measuredVisits += 1;
      if (latest.ratio >= 0.05) {
        criticalParcels.push({
          parcelId: parcel.id,
          parcelName: parcel.name,
          producerName: parcel.producerName,
          latestRatio: latest.ratio,
          plantsAffected: latest.plantsAffected,
          plantsObserved: latest.plantsObserved,
          observedAt: latest.observedAt,
        });
      }
    }
  }

  criticalParcels.sort((a, b) => b.latestRatio - a.latestRatio);

  return {
    totalParcels,
    coveredParcels,
    coverageRatio: totalParcels > 0 ? coveredParcels / totalParcels : 0,
    totalHectares,
    pendingReviewCount,
    reviewedCount,
    measuredVisits,
    averageIncidence: measuredVisits > 0 ? incidenceSum / measuredVisits : null,
    criticalParcels: criticalParcels.slice(0, 5),
  };
}
