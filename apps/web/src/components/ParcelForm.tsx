import { useState, type FormEvent } from 'react';
import type {
  Member,
  Parcel,
} from '../../../../packages/contracts/src/schemas.ts';
import { request } from '../lib/api.ts';

interface ParcelFormProps {
  associationId: string;
  parcel?: Parcel | null;
  members?: Member[];
  isCoordinator?: boolean;
  onSaved: () => void;
  onCancel: () => void;
}

export function ParcelForm({
  associationId,
  parcel = null,
  members = [],
  isCoordinator = false,
  onSaved,
  onCancel,
}: ParcelFormProps) {
  const [error, setError] = useState('');
  const [gpsStatus, setGpsStatus] = useState('');
  const [longitude, setLongitude] = useState(
    String(parcel?.location.coordinates[0] ?? -80.65),
  );
  const [latitude, setLatitude] = useState(
    String(parcel?.location.coordinates[1] ?? -4.84),
  );
  const isEdit = parcel !== null;

  function captureGps() {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Este dispositivo no expone geolocalización.');
      return;
    }
    setGpsStatus('Obteniendo ubicación GPS…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLongitude(position.coords.longitude.toFixed(6));
        setLatitude(position.coords.latitude.toFixed(6));
        setGpsStatus(
          `GPS fijado (±${Math.round(position.coords.accuracy)} m).`,
        );
      },
      () => {
        setGpsStatus(
          'No se pudo leer el GPS. Ingresa las coordenadas manualmente.',
        );
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    const data = new FormData(event.currentTarget);
    const assignedTo = data.get('assignedTo');
    const payload = {
      name: String(data.get('name') ?? ''),
      producerName: String(data.get('producer') ?? ''),
      crop: String(data.get('crop') ?? ''),
      hectares: Number(data.get('hectares')),
      location: {
        type: 'Point' as const,
        coordinates: [Number(longitude), Number(latitude)] as [number, number],
      },
      ...(isCoordinator && typeof assignedTo === 'string' && assignedTo
        ? { assignedTo }
        : {}),
    };

    try {
      await request(
        isEdit ? `/api/v1/parcels/${parcel.id}` : '/api/v1/parcels',
        associationId,
        {
          method: isEdit ? 'PATCH' : 'POST',
          body: JSON.stringify(payload),
        },
      );
      onSaved();
    } catch {
      setError(
        isEdit
          ? 'No se pudo actualizar la parcela. Comprueba la conexión y los campos.'
          : 'No se pudo registrar la parcela. Comprueba la conexión y los campos.',
      );
    }
  }

  return (
    <section className="panel editor">
      <div className="section-heading">
        <h2>{isEdit ? 'Editar parcela' : 'Registrar parcela'}</h2>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancelar
        </button>
      </div>
      <form onSubmit={save}>
        <div className="form-grid">
          <label>
            Nombre de parcela
            <input
              name="name"
              defaultValue={parcel?.name ?? ''}
              required
              maxLength={100}
            />
          </label>
          <label>
            Productor
            <input
              name="producer"
              defaultValue={parcel?.producerName ?? ''}
              required
              maxLength={100}
            />
          </label>
          <label>
            Cultivo
            <input
              name="crop"
              defaultValue={parcel?.crop ?? 'Banano orgánico'}
              required
              maxLength={100}
            />
          </label>
          <label>
            Superficie (ha)
            <input
              name="hectares"
              type="number"
              step="0.001"
              min="0.001"
              max="10000"
              defaultValue={parcel?.hectares ?? ''}
              required
            />
          </label>
          <label>
            Longitud
            <input
              name="longitude"
              type="number"
              step="any"
              min="-180"
              max="180"
              value={longitude}
              onChange={(event) => setLongitude(event.target.value)}
              required
            />
          </label>
          <label>
            Latitud
            <input
              name="latitude"
              type="number"
              step="any"
              min="-90"
              max="90"
              value={latitude}
              onChange={(event) => setLatitude(event.target.value)}
              required
            />
          </label>
          {isCoordinator && members.length > 0 && (
            <label>
              Técnico asignado
              <select
                name="assignedTo"
                defaultValue={parcel?.assignedTo ?? members[0]?.userId ?? ''}
              >
                {members.map((member) => (
                  <option key={member.userId} value={member.userId}>
                    {member.name} (
                    {member.role === 'coordinator' ? 'Coordinador' : 'Técnico'})
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="ds-inline-actions">
          <button
            type="button"
            className="ds-btn ds-btn--secondary"
            onClick={captureGps}
          >
            Usar ubicación GPS actual
          </button>
          {gpsStatus && (
            <span className="small" role="status">
              {gpsStatus}
            </span>
          )}
        </div>
        <p className="small">
          {isEdit
            ? 'Los cambios quedan registrados en la auditoría de la asociación.'
            : 'Confirma la ubicación real antes del piloto. Si no eliges técnico, se asignará a tu usuario.'}
        </p>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <button>{isEdit ? 'Guardar cambios' : 'Guardar parcela'}</button>
      </form>
    </section>
  );
}
