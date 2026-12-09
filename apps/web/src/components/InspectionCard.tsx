import { useEffect, useState, type FormEvent } from 'react';
import type { Inspection } from '../../../../packages/contracts/src/schemas.ts';
import { db, type Draft } from '../lib/offline.ts';
import { request } from '../lib/api.ts';
import { formatPercent } from '../lib/incidence.ts';
import { prepareDraftRetry } from '../lib/sync-queue.ts';

// A draft keeps its photos as blobs in IndexedDB, so they have no server URL
// yet. Without this the technician sees an empty card and cannot tell whether
// the evidence survived, which is exactly what the offline flow promises.
function DraftPhotos({ photos }: { photos: Draft['photos'] }) {
  const [urls, setUrls] = useState<{ id: string; url: string }[]>([]);
  useEffect(() => {
    const created = photos.map((photo) => ({
      id: photo.id,
      url: URL.createObjectURL(photo.blob),
    }));
    setUrls(created);
    return () => {
      for (const photo of created) URL.revokeObjectURL(photo.url);
    };
  }, [photos]);
  if (!urls.length) return null;
  return (
    <div className="photos">
      {urls.map((photo) => (
        <img
          key={photo.id}
          src={photo.url}
          alt="Evidencia de inspección"
          loading="lazy"
        />
      ))}
    </div>
  );
}

export function InspectionCard({
  inspection,
  parcelName,
  associationId,
  isCoordinator,
  draft,
  onChanged,
  onOpenPhoto,
}: {
  inspection: Inspection;
  parcelName: string;
  associationId: string;
  isCoordinator: boolean;
  draft?: Draft;
  onChanged: () => void;
  onOpenPhoto?: (url: string, alt: string) => void;
}) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const label = draft
    ? draft.state === 'conflict'
      ? 'Conflicto: revisar'
      : draft.state === 'blocked'
        ? 'Envío bloqueado'
        : 'Pendiente de sincronizar'
    : inspection.status === 'reviewed'
      ? 'Revisada'
      : inspection.status === 'submitted'
        ? 'Enviada'
        : 'Borrador en servidor';

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    const values = new FormData(event.currentTarget);
    try {
      await request(
        `/api/v1/inspections/${inspection.id}/reviews`,
        associationId,
        {
          method: 'POST',
          body: JSON.stringify({
            operationId: crypto.randomUUID(),
            expectedVersion: inspection.version,
            notes: values.get('review'),
            followUp: values.get('followUp') === 'on',
          }),
        },
      );
      onChanged();
    } catch {
      setError(
        'No se pudo registrar la revisión. Comprueba la conexión y actualiza para revisar posibles cambios.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function recover() {
    if (!draft) return;
    // Keep original evidence locally; the user explicitly creates a distinct inspection.
    const id = crypto.randomUUID();
    await db.transaction('rw', db.drafts, async () => {
      await db.drafts.add({
        ...prepareDraftRetry(draft, 0),
        id,
        photos: draft.photos.map((p) => ({ ...p, id: crypto.randomUUID() })),
      });
      await db.drafts.delete(draft.id);
    });
    onChanged();
  }

  async function retryBlocked() {
    if (!draft) return;
    await db.drafts.put(prepareDraftRetry(draft, draft.expectedVersion));
    onChanged();
  }

  async function discardDraft() {
    if (!draft) return;
    if (
      !window.confirm(
        '¿Descartar este borrador local? Esta acción no afecta registros ya enviados al servidor.',
      )
    )
      return;
    await db.drafts.delete(draft.id);
    onChanged();
  }

  return (
    <article className="panel inspection-card">
      <div className="section-heading">
        <span className="eyebrow">{parcelName}</span>
        <span className={`status ${draft ? 'pending' : inspection.status}`}>
          {label}
        </span>
      </div>
      <p className="observation">{inspection.notes}</p>
      <p className="small sampling-summary">
        {inspection.sampling
          ? `Muestreo: ${inspection.sampling.plantsAffected} de ${inspection.sampling.plantsObserved} plantas con síntomas (incidencia ${formatPercent(
              inspection.sampling.plantsAffected /
                inspection.sampling.plantsObserved,
            )}).`
          : 'Sin muestreo registrado.'}
      </p>
      <div className="small">
        {new Date(inspection.observedAt).toLocaleString('es-PE')} ·{' '}
        {inspection.biosecurity
          ? 'Bioseguridad registrada'
          : 'Checklist pendiente'}
      </div>
      {draft && draft.photos.length > 0 && (
        <DraftPhotos photos={draft.photos} />
      )}
      {!draft && inspection.photoIds.length > 0 && (
        <div className="photos">
          {inspection.photoIds.map((id, index) => {
            const url = `/api/v1/photos/${id}?associationId=${associationId}`;
            const alt = 'Evidencia de inspección';
            const caption = `Evidencia ${index + 1} de ${parcelName}`;
            if (onOpenPhoto) {
              return (
                <button
                  key={id}
                  type="button"
                  className="ds-photo-thumb"
                  aria-label={`Ampliar ${caption}`}
                  onClick={() => onOpenPhoto(url, caption)}
                >
                  <img src={url} alt={alt} loading="lazy" />
                </button>
              );
            }
            return (
              <a key={id} href={url} target="_blank" rel="noreferrer">
                <img src={url} alt={alt} loading="lazy" />
              </a>
            );
          })}
        </div>
      )}
      {draft?.state === 'conflict' && (
        <div className="conflict">
          <p>
            El servidor tiene otra versión ({draft.error ?? 'VERSION_CONFLICT'}
            ). Tu registro sigue en este dispositivo. Puedes conservarlo como
            una inspección nueva sin sobrescribir la evidencia anterior, o
            descartarlo.
          </p>
          <div className="ds-inline-actions">
            <button className="secondary" onClick={() => void recover()}>
              Conservar como nueva inspección
            </button>
            <button
              type="button"
              className="ds-btn ds-btn--ghost"
              onClick={() => void discardDraft()}
            >
              Descartar borrador
            </button>
          </div>
        </div>
      )}
      {draft?.state === 'blocked' && (
        <div className="conflict">
          <p className="error">
            El servidor rechazó este envío ({draft.error}). Conservamos el
            borrador; solicita revisión del coordinador antes de reintentar.
          </p>
          <div className="ds-inline-actions">
            <button
              type="button"
              className="secondary"
              onClick={() => void retryBlocked()}
            >
              Reintentar envío
            </button>
            <button
              type="button"
              className="ds-btn ds-btn--ghost"
              onClick={() => void discardDraft()}
            >
              Descartar borrador
            </button>
          </div>
        </div>
      )}
      {isCoordinator && !draft && inspection.status === 'submitted' && (
        <form className="review-form" onSubmit={review}>
          <label>
            Revisión del coordinador
            <textarea name="review" required maxLength={5000} rows={2} />
          </label>
          <label className="check">
            <input type="checkbox" name="followUp" />
            Requiere seguimiento
          </label>
          <button disabled={busy}>
            {busy ? 'Registrando…' : 'Registrar revisión'}
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </article>
  );
}
