import type {
  Inspection,
  Parcel,
  ReviewRecord,
  SpatialRadar,
} from '../../../../packages/contracts/src/schemas.ts';
import { buildExecutiveReport } from '../lib/executive-report.ts';
import { formatShortDate } from '../lib/format.ts';
import { formatPercent } from '../lib/incidence.ts';

interface ExecutiveReportProps {
  coordinatorName: string;
  parcels: Parcel[];
  inspections: Inspection[];
  reviews: ReviewRecord[];
  radar: SpatialRadar | null;
  onClose: () => void;
}

export function ExecutiveReport({
  coordinatorName,
  parcels,
  inspections,
  reviews,
  radar,
  onClose,
}: ExecutiveReportProps) {
  const report = buildExecutiveReport(parcels, inspections, reviews, radar);

  return (
    <article
      className="ds-report"
      aria-label="Informe ejecutivo semanal de la asociación"
    >
      <div className="ds-report-actions">
        <button
          type="button"
          className="ds-btn ds-btn--secondary"
          onClick={onClose}
        >
          Volver a revisión
        </button>
        <button
          type="button"
          className="ds-btn ds-btn--primary"
          onClick={() => window.print()}
        >
          Imprimir / Guardar PDF
        </button>
      </div>
      <header className="ds-report-head">
        <div>
          <span className="ds-eyebrow">CHIRA OS · INFORME EJECUTIVO</span>
          <h2>Resumen fitosanitario de la asociación</h2>
          <p className="small">
            Emitido el {formatShortDate(report.generatedAt)} · Coordinador:{' '}
            {coordinatorName}
          </p>
        </div>
      </header>
      <dl className="ds-report-summary">
        <div>
          <dt>Cobertura</dt>
          <dd>
            {report.coveredParcels}/{report.totalParcels} (
            {formatPercent(report.coverageRatio)})
          </dd>
        </div>
        <div>
          <dt>Superficie monitoreada</dt>
          <dd>{report.totalHectares.toLocaleString('es-PE')} ha</dd>
        </div>
        <div>
          <dt>Incidencia promedio</dt>
          <dd>
            {report.averageIncidence === null
              ? 'Sin muestreo'
              : formatPercent(report.averageIncidence)}
          </dd>
        </div>
        <div>
          <dt>Seguimientos</dt>
          <dd>
            {report.openFollowUps} abiertos · {report.resolvedFollowUps}{' '}
            verificados
          </dd>
        </div>
      </dl>
      {report.clusterCount > 0 && (
        <p className="small">
          Radar espacial PostGIS: {report.clusterCount} zona(s) con parcelas
          vecinas en incidencia elevada (≤ {radar?.radiusMeters ?? 500} m).
        </p>
      )}
      <table className="ds-exec-table">
        <thead>
          <tr>
            <th>Parcela</th>
            <th>Productor</th>
            <th>Superficie</th>
            <th>Visitas</th>
            <th>Última incidencia</th>
            <th>Señales</th>
          </tr>
        </thead>
        <tbody>
          {report.rows.map((row) => (
            <tr key={row.parcelId}>
              <td>
                <strong>{row.parcelName}</strong>
              </td>
              <td>{row.producerName}</td>
              <td>{row.hectares} ha</td>
              <td>{row.visitCount}</td>
              <td>
                {row.latestRatio === null
                  ? 'Sin muestreo'
                  : `${formatPercent(row.latestRatio)} (${row.plantsAffected}/${row.plantsObserved})`}
              </td>
              <td>
                {[
                  row.deltaRatio !== null
                    ? `Δ +${formatPercent(row.deltaRatio)}`
                    : null,
                  row.inSpatialCluster ? 'Zona vecina' : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <footer className="ds-report-foot">
        <p>
          Este informe resume conteos de campo e incidencia observada. No
          constituye un diagnóstico de laboratorio ni reemplaza la evaluación
          agronómica oficial.
        </p>
        <div className="ds-exec-sign">
          <span>Firma del coordinador: ____________________________</span>
          <span>Fecha: {formatShortDate(report.generatedAt)}</span>
        </div>
      </footer>
    </article>
  );
}
