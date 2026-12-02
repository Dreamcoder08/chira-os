import type {
  Inspection,
  Parcel,
} from '../../../../packages/contracts/src/schemas.ts';
import { computeAssociationMetrics } from '../lib/analytics.ts';
import { formatPercent } from '../lib/incidence.ts';
import { formatShortDate } from '../lib/format.ts';

interface AnalyticsPanelProps {
  parcels: Parcel[];
  inspections: Inspection[];
  liveConnected: boolean;
  onOpenParcel: (parcelId: string) => void;
}

export function AnalyticsPanel({
  parcels,
  inspections,
  liveConnected,
  onOpenParcel,
}: AnalyticsPanelProps) {
  const metrics = computeAssociationMetrics(parcels, inspections);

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
        {liveConnected && (
          <span className="ds-chip ds-chip--online" role="status">
            En vivo
          </span>
        )}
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
            {metrics.criticalParcels.map((item) => (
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
                    {item.plantsAffected}/{item.plantsObserved}) ·{' '}
                    {formatShortDate(item.observedAt)}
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
