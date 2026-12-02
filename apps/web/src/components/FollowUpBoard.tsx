import { useState } from 'react';
import type {
  AuditEvent,
  FollowUpStatus,
  ReviewRecord,
} from '../../../../packages/contracts/src/schemas.ts';
import { request } from '../lib/api.ts';

interface FollowUpBoardProps {
  associationId: string;
  reviews: ReviewRecord[];
  auditEvents: AuditEvent[];
  parcelNameForInspection: (inspectionId: string) => string;
  online: boolean;
  onUpdated: () => void;
}

const STATUS_LABEL: Record<FollowUpStatus, string> = {
  open: 'Abierto',
  in_progress: 'En atención',
  resolved: 'Verificado',
};

const ACTION_LABEL: Record<string, string> = {
  'parcel.created': 'Parcela registrada',
  'parcel.updated': 'Parcela actualizada',
  'inspection.edited': 'Borrador guardado',
  'inspection.submitted': 'Inspección enviada',
  'inspection.reviewed': 'Revisión registrada',
  'photo.confirmed': 'Foto confirmada',
  'follow_up.ready': 'Seguimiento en cola',
  'follow_up.updated': 'Seguimiento actualizado',
  'follow_up.resolved': 'Seguimiento verificado',
  'export.parcels': 'Exportación GeoJSON',
  'export.inspections': 'Exportación CSV',
};

export function FollowUpBoard({
  associationId,
  reviews,
  auditEvents,
  parcelNameForInspection,
  online,
  onUpdated,
}: FollowUpBoardProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const followUps = reviews.filter((review) => review.followUp);
  const openCount = followUps.filter(
    (review) => review.followUpStatus !== 'resolved',
  ).length;

  async function advance(inspectionId: string, nextStatus: FollowUpStatus) {
    setBusyId(inspectionId);
    setError('');
    try {
      await request(
        `/api/v1/reviews/${inspectionId}/follow-up`,
        associationId,
        {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      onUpdated();
    } catch {
      setError('No se pudo actualizar el estado del seguimiento.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="ds-followup-wrap" aria-label="Seguimiento y auditoría">
      {followUps.length > 0 && (
        <details className="ds-followup-panel" open={openCount > 0}>
          <summary>
            Seguimientos operativos{' '}
            <span className="ds-count">{openCount} abiertos</span>
          </summary>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          <ul className="ds-followup-list">
            {followUps.map((item) => (
              <li key={item.inspectionId} className="ds-followup-item">
                <div>
                  <strong>{parcelNameForInspection(item.inspectionId)}</strong>
                  <p className="small">{item.notes}</p>
                </div>
                <div className="ds-followup-controls">
                  <span className={`status ${item.followUpStatus}`}>
                    {STATUS_LABEL[item.followUpStatus]}
                  </span>
                  {item.followUpStatus === 'open' && (
                    <button
                      type="button"
                      className="ds-btn ds-btn--secondary"
                      disabled={!online || busyId === item.inspectionId}
                      onClick={() =>
                        void advance(item.inspectionId, 'in_progress')
                      }
                    >
                      Iniciar atención
                    </button>
                  )}
                  {item.followUpStatus !== 'resolved' && (
                    <button
                      type="button"
                      className="ds-btn ds-btn--primary"
                      disabled={!online || busyId === item.inspectionId}
                      onClick={() =>
                        void advance(item.inspectionId, 'resolved')
                      }
                    >
                      Marcar verificado
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
      {auditEvents.length > 0 && (
        <details className="ds-audit-panel">
          <summary>
            Trazabilidad reciente{' '}
            <span className="ds-count">{auditEvents.length}</span>
          </summary>
          <ol className="ds-audit-list">
            {auditEvents.slice(0, 12).map((event) => (
              <li key={event.id}>
                <span>{ACTION_LABEL[event.action] ?? event.action}</span>
                <time dateTime={event.createdAt}>
                  {new Date(event.createdAt).toLocaleString('es-PE')}
                </time>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
