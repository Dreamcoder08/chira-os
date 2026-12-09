import type {
  Consent,
  Inspection,
  Parcel,
} from '../../../../packages/contracts/src/schemas.ts';
import { parcelHistory } from '../lib/history.ts';
import { formatShortDate } from '../lib/format.ts';
import { formatPercent } from '../lib/incidence.ts';
import { Icon } from './icons.tsx';

interface ParcelMapCardProps {
  parcel: Parcel;
  index: number;
  inspections: Inspection[];
  consent?: Consent | null;
  canEdit?: boolean;
  canRecordConsent?: boolean;
  onClose: () => void;
  onReport: () => void;
  onNewInspection: () => void;
  onEdit?: () => void;
  onRecordConsent?: () => void;
}

export function ParcelMapCard({
  parcel,
  index,
  inspections,
  consent = null,
  canEdit = false,
  canRecordConsent = false,
  onClose,
  onReport,
  onNewInspection,
  onEdit,
  onRecordConsent,
}: ParcelMapCardProps) {
  const history = parcelHistory(inspections, parcel.id);

  return (
    <article className="ds-parcel-card">
      <button className="ds-icon-btn" aria-label="Cerrar" onClick={onClose}>
        <Icon name="close" size={16} />
      </button>
      <span className="ds-eyebrow">
        CHIRA / {String(index + 1).padStart(2, '0')}
      </span>
      <strong className="ds-parcel-name">{parcel.name}</strong>
      <p>{parcel.producerName}</p>
      <dl className="ds-parcel-facts">
        <div>
          <dt>Superficie</dt>
          <dd>{parcel.hectares} ha</dd>
        </div>
        <div>
          <dt>Cultivo</dt>
          <dd>{parcel.crop}</dd>
        </div>
        <div>
          <dt>Ubicación</dt>
          <dd>
            {parcel.location.coordinates[1].toFixed(4)},{' '}
            {parcel.location.coordinates[0].toFixed(4)}
          </dd>
        </div>
        <div>
          <dt>Ley 29733</dt>
          <dd>
            {consent
              ? `Vigente · ${formatShortDate(consent.acceptedAt)}`
              : 'Pendiente'}
          </dd>
        </div>
      </dl>
      <section
        className="ds-parcel-history"
        aria-label="Historial de la parcela"
      >
        <h3>Historial</h3>
        {history.length === 0 ? (
          <p className="ds-history-empty">Sin inspecciones registradas.</p>
        ) : (
          <ol>
            {history.map((entry) => (
              <li key={entry.id}>
                <span className="ds-history-date">
                  {formatShortDate(entry.observedAt)}
                </span>
                <span className="ds-history-value">
                  {entry.ratio === null
                    ? 'Sin muestreo'
                    : `Incidencia ${formatPercent(entry.ratio)}`}
                </span>
                <span className="ds-history-detail">
                  {entry.ratio === null
                    ? 'Sin conteo de plantas'
                    : `${entry.plantsAffected} de ${entry.plantsObserved} plantas`}
                </span>
                <span className="ds-history-status">
                  {entry.status === 'reviewed' ? 'Revisada' : 'Enviada'}
                </span>
              </li>
            ))}
          </ol>
        )}
      </section>
      <button className="ds-btn ds-btn--secondary" onClick={onReport}>
        Ver reporte
      </button>
      {!consent && canRecordConsent && onRecordConsent && (
        <button
          type="button"
          className="ds-btn ds-btn--secondary"
          onClick={onRecordConsent}
        >
          Registrar consentimiento
        </button>
      )}
      {canEdit && onEdit && (
        <button className="ds-btn ds-btn--secondary" onClick={onEdit}>
          Editar parcela
        </button>
      )}
      <button className="ds-btn ds-btn--primary" onClick={onNewInspection}>
        Nueva inspección
      </button>
    </article>
  );
}
