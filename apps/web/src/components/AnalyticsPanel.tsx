import type {
  Inspection,
  Parcel,
  SpatialRadar,
} from '../../../../packages/contracts/src/schemas.ts';
import { computeAssociationMetrics } from '../lib/analytics.ts';
import { formatPercent } from '../lib/incidence.ts';
import { formatShortDate } from '../lib/format.ts';

interface AnalyticsPanelProps {
  parcels: Parcel[];
  inspections: Inspection[];
  liveConnected: boolean;
  radar?: SpatialRadar | null;
  onOpenParcel: (parcelId: string) => void;
  onOpenExecutiveReport?: () => void;
}

export function AnalyticsPanel({
  parcels,
  inspections,
  liveConnected,
  radar = null,
  onOpenParcel,
  onOpenExecutiveReport,
}: AnalyticsPanelProps) {
  const metrics = computeAssociationMetrics(parcels, inspections);
  const accelByParcel = new Map(
    (radar?.acceleratingParcels ?? []).map((item) => [item.parcelId, item]),
  );
  const parcelName = (id: string) =>
    parcels.find((p) => p.id === id)?.name ?? 'Parcela';

  return (
    <section
      className="ds-analytics"
      aria-label="Panel agronómico de la asociación"
    >
      <div className="ds-analytics-head">
        <div>
          <h3>Panel agronómico</h3>
          <p className="small">
            Indicadores de cobertura e incidencia observada (requiere evaluación
            agronómica).
          </p>
        </div>
        <div className="ds-inline-actions" style={{ margin: 0 }}>
          {liveConnected && (
            <span className="ds-chip ds-chip--online" role="status">
              En vivo
            </span>
          )}
          {onOpenExecutiveReport && (
            <button
              type="button"
              className="ds-btn ds-btn--secondary"
              onClick={onOpenExecutiveReport}
            >
              Informe ejecutivo
            </button>
          )}
        </div>
      </div>
      <div className="ds-kpi-grid">
        <article className="ds-kpi-card">
          <span>Cobertura</span>
          <strong>
            {metrics.coveredParcels}/{metrics.totalParcels}
          </strong>
          <small>{formatPercent(metrics.coverageRatio)} con visita</small>
        </article>
        <article className="ds-kpi-card">
          <span>Incidencia promedio</span>
          <strong>
            {metrics.averageIncidence === null
              ? '—'
              : formatPercent(metrics.averageIncidence)}
          </strong>
          <small>{metrics.measuredVisits} parcelas con muestreo</small>
        </article>
        <article className="ds-kpi-card">
          <span>Por revisar</span>
          <strong>{metrics.pendingReviewCount}</strong>
          <small>{metrics.reviewedCount} revisadas</small>
        </article>
        <article className="ds-kpi-card">
          <span>Superficie total</span>
          <strong>{metrics.totalHectares.toLocaleString('es-PE')} ha</strong>
          <small>Monitoreo activo</small>
        </article>
      </div>
      {metrics.criticalParcels.length > 0 && (
        <div className="ds-critical-list">
          <h4>Parcelas con mayor incidencia observada (≥ 5 %)</h4>
          <ul>
            {metrics.criticalParcels.map((item) => {
              const accel = accelByParcel.get(item.parcelId);
              return (
                <li key={item.parcelId}>
                  <button
                    type="button"
                    className="ds-critical-row"
                    onClick={() => onOpenParcel(item.parcelId)}
                  >
                    <span>
                      <strong>{item.parcelName}</strong> · {item.producerName}
                    </span>
                    <span>
                      <b>{formatPercent(item.latestRatio)}</b> (
                      {item.plantsAffected}/{item.plantsObserved})
                      {accel && ` · Δ +${formatPercent(accel.delta)}`} ·{' '}
                      {formatShortDate(item.observedAt)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {radar && radar.clusters.length > 0 && (
        <div className="ds-critical-list">
          <h4>
            Radar espacial PostGIS (parcelas vecinas ≤ {radar.radiusMeters} m)
          </h4>
          <ul>
            {radar.clusters.map((cluster) => (
              <li key={cluster.parcelIds.join('-')}>
                <button
                  type="button"
                  className="ds-critical-row"
                  onClick={() => {
                    const first = cluster.parcelIds[0];
                    if (first) onOpenParcel(first);
                  }}
                >
                  <span>
                    <strong>
                      {cluster.parcelIds.map(parcelName).join(' · ')}
                    </strong>
                  </span>
                  <span>
                    {cluster.parcelIds.length} parcelas · mín.{' '}
                    {cluster.minDistanceMeters} m
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
