import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AuditEvent,
  Consent,
  Inspection,
  Member,
  Parcel,
  Polygon,
  ReviewRecord,
  SpatialRadar,
} from '../../../packages/contracts/src/schemas.ts';
import {
  db,
  storeProfile,
  prepareOffline,
  synchronize,
  clearLocalData,
  type Profile,
} from './lib/offline.ts';
import { ApiError, request } from './lib/api.ts';
import { Login } from './components/Login.tsx';
import { InspectionForm } from './components/InspectionForm.tsx';
import { InspectionCard } from './components/InspectionCard.tsx';
import { pendingWork } from './lib/workload.ts';
import { ParcelForm } from './components/ParcelForm.tsx';
import {
  finishLogout,
  logoutPending,
  markLogoutPending,
} from './lib/logout.ts';
import { WorkspaceFilters } from './components/WorkspaceFilters.tsx';
import { AppShell } from './components/AppShell.tsx';
import { ParcelMapCard } from './components/ParcelMapCard.tsx';
import { PhotoLightbox } from './components/PhotoLightbox.tsx';
import { CommandPalette } from './components/CommandPalette.tsx';
import { buildCommandItems } from './lib/commands.ts';
import { formatStorageQuota } from './lib/field-helpers.ts';
import { useDialogFocus } from './hooks/useDialogFocus.ts';
import {
  VIEW,
  formatLocation,
  parseLocation,
  type View,
} from './lib/router.ts';

const ParcelMap = lazy(() => import('./components/ParcelMap.tsx'));
const ParcelReport = lazy(() =>
  import('./components/ParcelReport.tsx').then((m) => ({
    default: m.ParcelReport,
  })),
);
const ExecutiveReport = lazy(() =>
  import('./components/ExecutiveReport.tsx').then((m) => ({
    default: m.ExecutiveReport,
  })),
);
const FollowUpBoard = lazy(() =>
  import('./components/FollowUpBoard.tsx').then((m) => ({
    default: m.FollowUpBoard,
  })),
);
const AnalyticsPanel = lazy(() =>
  import('./components/AnalyticsPanel.tsx').then((m) => ({
    default: m.AnalyticsPanel,
  })),
);

export function App() {
  const initialRoute = parseLocation(
    window.location.pathname,
    window.location.search,
    window.location.hash,
  );
  const [profile, setProfile] = useState<Profile | null>(null);
  const [associationId, setAssociationId] = useState('');
  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(navigator.onLine);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Parcel | null>(null);
  const [createParcel, setCreateParcel] = useState(false);
  const [editingParcel, setEditingParcel] = useState<Parcel | null>(null);
  const [lightbox, setLightbox] = useState<{ url: string; alt: string } | null>(
    null,
  );
  const [liveConnected, setLiveConnected] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [storageLabel, setStorageLabel] = useState<string | null>(null);
  const [sunlight, setSunlight] = useState(() => {
    try {
      return window.localStorage.getItem('chira.sunlight') === '1';
    } catch {
      return false;
    }
  });
  const [view, setViewState] = useState<View>(
    initialRoute?.view ?? VIEW.PARCELAS,
  );
  const [activeId, setActiveId] = useState<string | null>(
    initialRoute?.parcelId ?? null,
  );
  const [parcelSearch, setParcelSearch] = useState('');
  const [inspectionSearch, setInspectionSearch] = useState('');
  const [inspectionStatus, setInspectionStatus] = useState('all');
  const hasExplicitRoute = useRef(initialRoute !== null);
  const queryClient = useQueryClient();

  const navigate = useCallback(
    (
      nextView: View,
      options: { parcelId?: string | null; replace?: boolean } = {},
    ) => {
      const nextParcelId =
        options.parcelId !== undefined
          ? options.parcelId
          : nextView === VIEW.MAPA || nextView === VIEW.REPORTE
            ? activeId
            : null;
      hasExplicitRoute.current = true;
      setViewState(nextView);
      if (options.parcelId !== undefined) setActiveId(options.parcelId);
      const targetUrl = formatLocation({
        view: nextView,
        parcelId: nextParcelId,
      });
      const currentUrl = `${window.location.pathname}${window.location.search}`;
      if (currentUrl !== targetUrl) {
        if (options.replace) window.history.replaceState(null, '', targetUrl);
        else window.history.pushState(null, '', targetUrl);
      }
    },
    [activeId],
  );

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseLocation(
        window.location.pathname,
        window.location.search,
        window.location.hash,
      );
      if (!parsed) return;
      hasExplicitRoute.current = true;
      setViewState(parsed.view);
      setActiveId(parsed.parcelId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // A toast that never leaves ends up covering the work it announces.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    document.documentElement.dataset.contrast = sunlight ? 'sunlight' : '';
    try {
      window.localStorage.setItem('chira.sunlight', sunlight ? '1' : '0');
    } catch {
      // Ignore storage quota errors in private browsing.
    }
  }, [sunlight]);

  useEffect(() => {
    if (!profile) return;
    const onGlobalKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
        return;
      }
      if (event.altKey && !event.ctrlKey && !event.metaKey) {
        if (event.key === '1') {
          event.preventDefault();
          navigate(VIEW.PARCELAS);
        } else if (event.key === '2') {
          event.preventDefault();
          navigate(VIEW.INSPECCIONES);
        } else if (event.key === '3') {
          event.preventDefault();
          navigate(VIEW.MAPA);
        }
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [profile, navigate]);

  const isCoordinator =
    profile?.memberships.find((m) => m.associationId === associationId)
      ?.role === 'coordinator';

  const closeSheets = useCallback(() => {
    setSelected(null);
    setCreateParcel(false);
    setEditingParcel(null);
  }, []);

  useDialogFocus(
    selected !== null || createParcel || editingParcel !== null,
    closeSheets,
  );

  // A coordinator opens the review queue; a technician opens their parcels,
  // unless an explicit URL deep link was requested.
  useEffect(() => {
    if (!profile || !associationId || hasExplicitRoute.current) return;
    const defaultView = isCoordinator ? VIEW.INSPECCIONES : VIEW.PARCELAS;
    setViewState(defaultView);
    window.history.replaceState(
      null,
      '',
      formatLocation({ view: defaultView, parcelId: null }),
    );
  }, [isCoordinator, associationId, profile]);

  const changed = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ['workspace'] });
  }, [queryClient]);

  const login = useCallback((value: Profile) => {
    setProfile(value);
    setAssociationId(value.memberships[0]?.associationId ?? '');
    setNotice('');
  }, []);

  useEffect(() => {
    let active = true;
    async function boot() {
      try {
        if (logoutPending()) {
          if (navigator.onLine) await finishLogout();
          return;
        }
        if (navigator.onLine) {
          let value: Profile | undefined;
          try {
            value = await request<Profile>('/api/v1/session');
          } catch (error) {
            if (error instanceof ApiError) return;
          }
          if (value) {
            try {
              await storeProfile(value);
              if (active) login(value);
            } catch {
              if (active)
                setNotice(
                  'Hay datos de otro usuario en este dispositivo. Cierra la sesión y elimina sus datos antes de cambiar de cuenta.',
                );
            }
            return;
          }
        }
        const cached = await db.meta.get('profile');
        if (cached && active) login(cached.value);
      } finally {
        if (active) setLoading(false);
      }
    }
    void boot().catch(() => {
      if (active) setNotice('No se pudo abrir el almacenamiento local.');
    });
    return () => {
      active = false;
    };
  }, [login]);

  const local = useQuery({
    queryKey: ['workspace', profile?.user.id, associationId],
    networkMode: 'always',
    enabled: !!profile && !!associationId,
    queryFn: async () => ({
      parcels: await db.parcels
        .where('associationId')
        .equals(associationId)
        .toArray(),
      inspections: await db.inspections
        .where('associationId')
        .equals(associationId)
        .toArray(),
      drafts: await db.drafts
        .where('associationId')
        .equals(associationId)
        .toArray(),
    }),
  });

  useEffect(() => {
    if (!profile || !navigator.storage?.estimate) return;
    void navigator.storage
      .estimate()
      .then((est) => setStorageLabel(formatStorageQuota(est.usage, est.quota)))
      .catch(() => {});
  }, [profile, local.data?.drafts.length, local.data?.parcels.length]);

  const membersQuery = useQuery({
    queryKey: ['members', associationId],
    enabled: !!profile && !!associationId && !!isCoordinator && online,
    queryFn: async () => {
      try {
        const data = await request<Member[]>('/api/v1/members', associationId);
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
  });
  const members = membersQuery.data ?? [];
  const memberName = (userId: string) =>
    members.find((member) => member.userId === userId)?.name ?? null;

  const reviewsQuery = useQuery({
    queryKey: ['reviews', associationId],
    enabled: !!profile && !!associationId && !!isCoordinator && online,
    queryFn: async () => {
      try {
        const data = await request<ReviewRecord[]>(
          '/api/v1/reviews',
          associationId,
        );
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
  });
  const auditQuery = useQuery({
    queryKey: ['audit', associationId],
    enabled: !!profile && !!associationId && !!isCoordinator && online,
    queryFn: async () => {
      try {
        const data = await request<AuditEvent[]>(
          '/api/v1/audit?limit=25',
          associationId,
        );
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
  });
  const radarQuery = useQuery({
    queryKey: ['radar', associationId],
    enabled: !!profile && !!associationId && !!isCoordinator && online,
    queryFn: async () => {
      try {
        const data = await request<SpatialRadar>(
          '/api/v1/radar?radiusMeters=500',
          associationId,
        );
        return data && Array.isArray(data.clusters) ? data : null;
      } catch {
        return null;
      }
    },
  });
  const consentsQuery = useQuery({
    queryKey: ['consents', associationId],
    enabled: !!profile && !!associationId && online,
    queryFn: async () => {
      try {
        const data = await request<Consent[]>(
          '/api/v1/consents',
          associationId,
        );
        return Array.isArray(data) ? data : [];
      } catch {
        return [];
      }
    },
  });
  // list: a technician who reloads in the field must see what still has to be
  // sent. Runs once per session, so it never fights manual navigation or deep links.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current || !local.data) return;
    opened.current = true;
    if (!hasExplicitRoute.current && local.data.drafts.length > 0) {
      navigate(VIEW.INSPECCIONES, { replace: true });
    }
  }, [local.data, navigate]);

  const sync = useCallback(async () => {
    if (!associationId || !navigator.onLine) return;
    setBusy(true);
    try {
      const summary = await synchronize(associationId);
      if (summary.conflicted || summary.blocked || summary.failed) {
        const parts: string[] = [];
        if (summary.synced) parts.push(`${summary.synced} sincronizado(s)`);
        if (summary.conflicted)
          parts.push(`${summary.conflicted} en conflicto`);
        if (summary.blocked) parts.push(`${summary.blocked} bloqueado(s)`);
        if (summary.failed) parts.push(`${summary.failed} pendiente(s)`);
        setNotice(`Sincronización parcial: ${parts.join(' · ')}.`);
      } else {
        setNotice('Trabajo sincronizado.');
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setProfile(null);
        setNotice(
          'La sesión caducó. Vuelve a entrar con el mismo usuario; conservamos los borradores.',
        );
      } else
        setNotice(
          'No se completó la sincronización. Los borradores siguen en este dispositivo; revisa su estado y reintenta.',
        );
    } finally {
      setBusy(false);
      changed();
    }
  }, [associationId, changed]);

  useEffect(() => {
    const connected = () => {
      setOnline(true);
      if (logoutPending())
        void finishLogout().catch(() =>
          setNotice(
            'El cierre de sesión del servidor sigue pendiente; reintenta al recuperar conexión.',
          ),
        );
      else void sync();
    };
    const disconnected = () => setOnline(false);
    const otherTabLogout = (event: StorageEvent) => {
      if (event.key === 'chira.logoutPending' && event.newValue === '1') {
        setProfile(null);
        setAssociationId('');
        queryClient.clear();
      }
    };
    window.addEventListener('online', connected);
    window.addEventListener('offline', disconnected);
    window.addEventListener('storage', otherTabLogout);
    return () => {
      window.removeEventListener('online', connected);
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('storage', otherTabLogout);
    };
  }, [sync, queryClient]);

  useEffect(() => {
    if (associationId && navigator.onLine) void sync();
  }, [associationId, sync]);

  // Tenant-scoped SSE subscription keeps coordinators updated when new field
  // inspections or reviews arrive without manual refresh.
  useEffect(() => {
    if (!profile || !associationId || !online || !isCoordinator) {
      setLiveConnected(false);
      return;
    }
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource(
      `/api/v1/events?associationId=${encodeURIComponent(associationId)}`,
    );
    source.addEventListener('ready', () => setLiveConnected(true));
    source.addEventListener('update', () => {
      void prepareOffline(associationId)
        .then(() => {
          changed();
          void queryClient.invalidateQueries({
            queryKey: ['reviews', associationId],
          });
          void queryClient.invalidateQueries({
            queryKey: ['audit', associationId],
          });
        })
        .catch(() => {});
    });
    source.onerror = () => setLiveConnected(false);
    return () => {
      setLiveConnected(false);
      source.close();
    };
  }, [profile, associationId, online, isCoordinator, changed, queryClient]);

  async function download() {
    setBusy(true);
    try {
      await prepareOffline(associationId);
      await navigator.storage?.persist();
      setNotice('Parcelas disponibles sin conexión');
      changed();
    } catch {
      setNotice(
        'No se pudo preparar el trabajo. Comprueba tu conexión y vuelve a entrar si la sesión caducó.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    if (busy) return;
    const pending = await db.drafts.count();
    if (
      pending &&
      !window.confirm(
        'Hay borradores pendientes. Salir los eliminará de este dispositivo. Cancela para sincronizarlos primero. ¿Descartar y salir?',
      )
    )
      return;
    markLogoutPending();
    try {
      await finishLogout();
    } catch {
      setNotice(
        'Datos locales eliminados. Al recuperar conexión se cerrará la sesión del servidor.',
      );
    }
    setProfile(null);
    setAssociationId('');
    setSelected(null);
    setCreateParcel(false);
    setActiveId(null);
    queryClient.clear();
    await clearLocalData();
  }

  async function reload() {
    try {
      await prepareOffline(associationId);
      changed();
    } catch {
      setNotice('No se pudo actualizar la información.');
    }
  }

  if (loading) return <main className="loading">Abriendo Guardian…</main>;
  if (!profile)
    return (
      <>
        {notice && (
          <div role="status" className="notice">
            {notice}
          </div>
        )}
        <Login onLogin={login} />
      </>
    );

  const parcels = local.data?.parcels ?? [];
  const drafts = local.data?.drafts ?? [];
  const inspections = (local.data?.inspections ?? []).filter(
    (i) => !drafts.some((d) => d.id === i.id),
  );
  const active = activeId
    ? (parcels.find((parcel) => parcel.id === activeId) ?? null)
    : null;
  const activeIndex = active
    ? parcels.findIndex((parcel) => parcel.id === active.id)
    : -1;
  const name = (id: string) =>
    parcels.find((p) => p.id === id)?.name ?? 'Parcela de la asociación';
  /*
   * Pending work reads the unfiltered mirror: a search box narrows the view,
   * it never decides what is still owed.
   */
  const workload = pendingWork(parcels, drafts, local.data?.inspections ?? []);
  const matches = (search: string, ...values: string[]) =>
    values
      .join(' ')
      .toLocaleLowerCase('es')
      .includes(search.trim().toLocaleLowerCase('es'));
  const parcelMatches = (id: string, search: string, notes = '') => {
    const parcel = parcels.find((item) => item.id === id);
    return matches(
      search,
      parcel?.name ?? '',
      parcel?.producerName ?? '',
      parcel?.crop ?? '',
      notes,
    );
  };
  const visibleParcels = parcels.filter((parcel) =>
    parcelMatches(parcel.id, parcelSearch),
  );
  const visibleDrafts = drafts.filter(
    (draft) =>
      (inspectionStatus === 'all' || inspectionStatus === 'pending') &&
      parcelMatches(draft.parcelId, inspectionSearch, draft.notes),
  );
  const visibleInspections = inspections.filter(
    (inspection) =>
      (inspectionStatus === 'all' || inspectionStatus === inspection.status) &&
      parcelMatches(inspection.parcelId, inspectionSearch, inspection.notes),
  );

  const commandItems = buildCommandItems({
    parcels,
    isCoordinator: !!isCoordinator,
    sunlight,
    online,
  });

  function runCommand(commandId: string) {
    setCommandOpen(false);
    if (commandId === 'nav:parcelas') {
      navigate(VIEW.PARCELAS);
      return;
    }
    if (commandId === 'nav:inspecciones') {
      navigate(VIEW.INSPECCIONES);
      return;
    }
    if (commandId === 'nav:mapa') {
      navigate(VIEW.MAPA);
      return;
    }
    if (commandId === 'toggle:sunlight') {
      setSunlight((prev) => !prev);
      return;
    }
    if (commandId === 'action:sync') {
      void sync();
      return;
    }
    if (commandId === 'action:new-parcel') {
      setCreateParcel(true);
      return;
    }
    if (commandId.startsWith('parcel:map:')) {
      navigate(VIEW.MAPA, { parcelId: commandId.slice('parcel:map:'.length) });
      return;
    }
    if (commandId.startsWith('parcel:report:')) {
      navigate(VIEW.REPORTE, {
        parcelId: commandId.slice('parcel:report:'.length),
      });
      return;
    }
    if (commandId.startsWith('parcel:inspect:')) {
      const id = commandId.slice('parcel:inspect:'.length);
      const hit = parcels.find((p) => p.id === id);
      if (hit) setSelected(hit);
    }
  }

  return (
    <AppShell
      profile={profile}
      associationId={associationId}
      isCoordinator={!!isCoordinator}
      view={view}
      online={online}
      busy={busy}
      notice={notice}
      sunlight={sunlight}
      onNavigate={(nextView) => navigate(nextView)}
      onAssociationChange={(nextAssociationId) => {
        setSelected(null);
        setActiveId(null);
        hasExplicitRoute.current = false;
        setAssociationId(nextAssociationId);
      }}
      onLogout={() => void logout()}
      onOpenCommandPalette={() => setCommandOpen(true)}
      onToggleSunlight={() => setSunlight((prev) => !prev)}
    >
      <main className="ds-stage" data-view={view}>
        {view === VIEW.MAPA && (
          <div id="mapa" className="ds-map" data-visible="true">
            <Suspense
              fallback={<p className="ds-map-loading">Cargando mapa…</p>}
            >
              <ParcelMap
                parcels={parcels}
                inspections={local.data?.inspections ?? []}
                activeId={active?.id}
                onSelectParcel={(parcelId) => navigate(VIEW.MAPA, { parcelId })}
                onSaveBoundary={
                  isCoordinator && online
                    ? async (
                        parcelId: string,
                        boundary: Polygon,
                        estimatedHectares: number,
                      ) => {
                        await request(
                          `/api/v1/parcels/${parcelId}`,
                          associationId,
                          {
                            method: 'PATCH',
                            body: JSON.stringify({
                              boundary,
                              ...(estimatedHectares > 0
                                ? { hectares: estimatedHectares }
                                : {}),
                            }),
                          },
                        );
                        setNotice('Perímetro de parcela guardado.');
                        await reload();
                      }
                    : undefined
                }
              />
            </Suspense>
            <p className="ds-map-note">
              Referencia geográfica local. No incluye imágenes satelitales ni
              cartografía base.
            </p>
          </div>
        )}
        <section className="ds-heading" aria-labelledby="ds-title">
          <div className="ds-heading-copy">
            <h1 id="ds-title">
              {view === VIEW.PARCELAS
                ? 'Parcelas de tu equipo'
                : isCoordinator
                  ? 'Revisión de campo'
                  : 'Inspecciones de campo'}
            </h1>
            <p>
              {view === VIEW.PARCELAS
                ? 'Consulta tus parcelas, prepara una visita o registra una inspección.'
                : isCoordinator
                  ? 'Revisa las observaciones y la evidencia recogida por tu equipo.'
                  : 'Consulta tus visitas y los envíos guardados en este dispositivo.'}
            </p>
          </div>
          <div className="ds-heading-meta">
            <span className="ds-date">
              {new Date().toLocaleDateString('es-PE', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </span>
            <span className="ds-demo">
              Demostración · datos sintéticos · sin diagnóstico automático
            </span>
          </div>
        </section>
        {active && view === VIEW.MAPA && (
          <ParcelMapCard
            parcel={active}
            index={activeIndex}
            inspections={local.data?.inspections ?? []}
            consent={
              (consentsQuery.data ?? []).find(
                (entry) => entry.parcelId === active.id,
              ) ?? null
            }
            canEdit={!!isCoordinator && online}
            canRecordConsent={online}
            onClose={() => navigate(VIEW.MAPA, { parcelId: null })}
            onReport={() => navigate(VIEW.REPORTE, { parcelId: active.id })}
            onEdit={() => setEditingParcel(active)}
            onRecordConsent={() => {
              if (!associationId) return;
              void request<Consent>('/api/v1/consents', associationId, {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({
                  parcelId: active.id,
                  producerName: active.producerName,
                  consentVersion: 'ley-29733-v1',
                }),
              })
                .then(() => {
                  setNotice('Consentimiento Ley 29733 registrado.');
                  void queryClient.invalidateQueries({
                    queryKey: ['consents', associationId],
                  });
                })
                .catch(() =>
                  setNotice('No pudimos registrar el consentimiento.'),
                );
            }}
            onNewInspection={() => {
              setSelected(active);
              setActiveId(null);
            }}
          />
        )}
        <section className="ds-dock" hidden={view === VIEW.MAPA}>
          <div className="ds-dock-body">
            <div className="ds-sync">
              <div className="ds-sync-copy">
                <strong role="status">
                  {drafts.length
                    ? `${drafts.length} envío${drafts.length === 1 ? '' : 's'} pendiente${drafts.length === 1 ? '' : 's'} en este dispositivo`
                    : 'Sin envíos locales pendientes'}
                </strong>
                <p>
                  Prepara tus parcelas antes de salir. Los envíos pendientes se
                  reintentan al volver la señal.
                  {storageLabel ? ` · ${storageLabel}` : ''}
                </p>
              </div>
              <div className="ds-sync-actions">
                <button
                  className="ds-btn ds-btn--secondary"
                  disabled={!online || busy}
                  onClick={() => void download()}
                >
                  Preparar trabajo offline
                </button>
                <button
                  className="ds-btn ds-btn--primary"
                  disabled={!online || busy}
                  onClick={() => void sync()}
                >
                  {busy ? 'Sincronizando…' : 'Sincronizar ahora'}
                </button>
              </div>
            </div>
            <details className="ds-stats" aria-label="Resumen del equipo">
              <summary>Resumen del equipo</summary>
              <div>
                <span>PARCELAS EN ESTE EQUIPO</span>
                <strong>{parcels.length.toString().padStart(2, '0')}</strong>
                <small>Listas para la próxima visita</small>
              </div>
              <div>
                <span>SUPERFICIE REGISTRADA</span>
                <strong>
                  {parcels
                    .reduce((sum, parcel) => sum + parcel.hectares, 0)
                    .toLocaleString('es-PE')}{' '}
                  <em>ha</em>
                </strong>
                <small>Trabajo a escala de cada productor</small>
              </div>
              <div>
                <span>ENVÍOS PENDIENTES</span>
                <strong>
                  {drafts.length.toString().padStart(2, '0')}{' '}
                  {drafts.length > 0 && <i className="dot amber" />}
                </strong>
                <small>
                  {drafts.length
                    ? 'Conservados en este dispositivo'
                    : 'Sin borradores locales pendientes'}
                </small>
              </div>
            </details>
            <div className="ds-dock-tabs" role="tablist" aria-label="Panel">
              <button
                type="button"
                role="tab"
                className="ds-tab"
                aria-selected={view === VIEW.PARCELAS}
                onClick={() => navigate(VIEW.PARCELAS)}
              >
                Parcelas <span className="ds-count">{parcels.length}</span>
              </button>
              <button
                type="button"
                role="tab"
                className="ds-tab"
                aria-selected={view === VIEW.INSPECCIONES}
                onClick={() => navigate(VIEW.INSPECCIONES)}
              >
                Inspecciones{' '}
                <span className="ds-count">
                  {drafts.length + inspections.length}
                </span>
              </button>
            </div>
            <div className="ds-dock-scroll">
              <section id="parcelas" hidden={view !== VIEW.PARCELAS}>
                <div className="ds-section-head">
                  <div>
                    <h2>
                      Mis parcelas{' '}
                      <span className="ds-count">{parcels.length}</span>
                    </h2>
                    <p className="muted">
                      Cada parcela, su historia y sus próximas visitas.
                    </p>
                  </div>
                  <button
                    className="ds-btn ds-btn--secondary"
                    disabled={!online}
                    onClick={() => setCreateParcel(true)}
                  >
                    Registrar parcela
                  </button>
                </div>
                {workload.length > 0 && (
                  <section
                    className="ds-workload"
                    aria-label="Trabajo pendiente"
                  >
                    <h3>
                      Trabajo pendiente{' '}
                      <span className="ds-count">{workload.length}</span>
                    </h3>
                    <ul>
                      {workload.map((item) => (
                        <li key={`${item.kind}-${item.parcelId}`}>
                          <button
                            type="button"
                            className="ds-workload-item"
                            onClick={() => {
                              if (item.kind === 'draft') {
                                navigate(VIEW.INSPECCIONES);
                                return;
                              }
                              const parcel = parcels.find(
                                (candidate) => candidate.id === item.parcelId,
                              );
                              if (parcel) setSelected(parcel);
                            }}
                          >
                            <span className="ds-workload-name">
                              {item.parcelName}
                            </span>
                            <span className="ds-workload-state">
                              {item.kind === 'draft'
                                ? 'Borrador sin enviar'
                                : 'Sin registrar'}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                <WorkspaceFilters
                  subject="parcelas"
                  search={parcelSearch}
                  onSearch={setParcelSearch}
                />
                <p className="ds-results" role="status">
                  {visibleParcels.length} de {parcels.length} parcelas
                </p>
                {parcels.length > 0 && visibleParcels.length === 0 && (
                  <div className="ds-empty">
                    Sin resultados con estos filtros.
                  </div>
                )}
                <div className="ds-parcel-grid">
                  {visibleParcels.map((parcel, index) => (
                    <article
                      className="ds-parcel-tile"
                      key={parcel.id}
                      data-active={active?.id === parcel.id}
                    >
                      <button
                        type="button"
                        className="ds-parcel-open"
                        onClick={() =>
                          navigate(VIEW.MAPA, { parcelId: parcel.id })
                        }
                        aria-label={`Ver ${parcel.name} en el mapa`}
                      >
                        <span className="ds-parcel-code">
                          CHIRA / {String(index + 1).padStart(2, '0')}
                        </span>
                        <span className="ds-parcel-crop">{parcel.crop}</span>
                      </button>
                      <div className="ds-parcel-info">
                        <h3>{parcel.name}</h3>
                        <p>{parcel.producerName}</p>
                        <div className="ds-parcel-meta">
                          <span>
                            <strong>{parcel.hectares} ha</strong>Superficie
                          </span>
                          <span>
                            <strong>
                              {memberName(parcel.assignedTo) ?? 'Querecotillo'}
                            </strong>
                            {memberName(parcel.assignedTo)
                              ? 'Asignado'
                              : 'Valle del Chira'}
                          </span>
                        </div>
                        <div className="ds-parcel-actions">
                          <button
                            className="ds-btn ds-btn--secondary ds-btn--block"
                            onClick={() => setSelected(parcel)}
                          >
                            Nueva inspección
                          </button>
                          {isCoordinator && (
                            <button
                              type="button"
                              className="ds-btn ds-btn--ghost"
                              disabled={!online}
                              onClick={() => setEditingParcel(parcel)}
                            >
                              Editar
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
                {parcels.length === 0 && (
                  <div className="ds-empty">
                    Prepara tu trabajo offline para ver las parcelas asignadas,
                    o registra tu primera parcela.
                  </div>
                )}
              </section>
              <section id="inspecciones" hidden={view !== VIEW.INSPECCIONES}>
                <div className="ds-section-head">
                  <div>
                    <h2>Registro de campo</h2>
                    <p className="muted">
                      Observaciones con evidencia y revisión humana.
                    </p>
                  </div>
                  <span className="small">
                    {drafts.length + inspections.length} registros
                  </span>
                </div>
                <div className="ds-queue" aria-label="Cola de trabajo">
                  <span>En este dispositivo: {drafts.length}</span>
                  <span>
                    Por revisar:{' '}
                    {inspections.filter((i) => i.status === 'submitted').length}
                  </span>
                  <span>
                    Revisadas:{' '}
                    {inspections.filter((i) => i.status === 'reviewed').length}
                  </span>
                </div>
                {isCoordinator && view === VIEW.INSPECCIONES && (
                  <Suspense
                    fallback={
                      <div className="ds-empty">Cargando analítica…</div>
                    }
                  >
                    <AnalyticsPanel
                      parcels={parcels}
                      inspections={local.data?.inspections ?? []}
                      liveConnected={liveConnected}
                      radar={radarQuery.data ?? null}
                      onOpenParcel={(parcelId) =>
                        navigate(VIEW.MAPA, { parcelId })
                      }
                      onOpenExecutiveReport={() => navigate(VIEW.EJECUTIVO)}
                    />
                    <FollowUpBoard
                      associationId={associationId}
                      reviews={reviewsQuery.data ?? []}
                      auditEvents={auditQuery.data ?? []}
                      parcelNameForInspection={(inspectionId) => {
                        const hit = (local.data?.inspections ?? []).find(
                          (item) => item.id === inspectionId,
                        );
                        return hit
                          ? name(hit.parcelId)
                          : 'Parcela de la asociación';
                      }}
                      online={online}
                      onUpdated={() => {
                        void reviewsQuery.refetch();
                        void auditQuery.refetch();
                      }}
                    />
                  </Suspense>
                )}
                <WorkspaceFilters
                  subject="inspecciones"
                  search={inspectionSearch}
                  onSearch={setInspectionSearch}
                  status={inspectionStatus}
                  onStatus={setInspectionStatus}
                />
                <p className="ds-results" role="status">
                  {visibleDrafts.length + visibleInspections.length} de{' '}
                  {drafts.length + inspections.length} registros
                </p>
                {drafts.length + inspections.length > 0 &&
                  visibleDrafts.length + visibleInspections.length === 0 && (
                    <div className="ds-empty">
                      Sin resultados con estos filtros.
                    </div>
                  )}
                <div className="ds-inspection-grid">
                  {visibleDrafts.map((draft) => (
                    <InspectionCard
                      key={draft.id}
                      inspection={
                        {
                          ...draft,
                          photoIds: draft.photos.map((photo) => photo.id),
                          status: 'draft',
                          version: Math.max(1, draft.expectedVersion),
                        } as Inspection
                      }
                      draft={draft}
                      parcelName={name(draft.parcelId)}
                      associationId={associationId}
                      isCoordinator={false}
                      onChanged={changed}
                    />
                  ))}
                  {visibleInspections.map((inspection) => (
                    <InspectionCard
                      key={inspection.id}
                      inspection={inspection}
                      parcelName={name(inspection.parcelId)}
                      associationId={associationId}
                      isCoordinator={!!isCoordinator}
                      onChanged={() => {
                        void reload();
                        void reviewsQuery.refetch();
                        void auditQuery.refetch();
                      }}
                      onOpenPhoto={(url, alt) => setLightbox({ url, alt })}
                    />
                  ))}
                </div>
                {!drafts.length && !inspections.length && (
                  <div className="ds-empty">
                    Las próximas visitas aparecerán aquí. Empieza desde una
                    parcela.
                  </div>
                )}
              </section>
              {active && (
                <section id="reporte" hidden={view !== VIEW.REPORTE}>
                  {view === VIEW.REPORTE && (
                    <Suspense
                      fallback={
                        <div className="ds-empty">Cargando reporte…</div>
                      }
                    >
                      <ParcelReport
                        parcel={active}
                        inspections={local.data?.inspections ?? []}
                        onClose={() =>
                          navigate(VIEW.MAPA, { parcelId: active.id })
                        }
                      />
                    </Suspense>
                  )}
                </section>
              )}
              {isCoordinator && (
                <section
                  id="reporte-ejecutivo"
                  hidden={view !== VIEW.EJECUTIVO}
                >
                  {view === VIEW.EJECUTIVO && (
                    <Suspense
                      fallback={
                        <div className="ds-empty">
                          Cargando reporte ejecutivo…
                        </div>
                      }
                    >
                      <ExecutiveReport
                        coordinatorName={profile.user.name}
                        parcels={parcels}
                        inspections={local.data?.inspections ?? []}
                        reviews={reviewsQuery.data ?? []}
                        radar={radarQuery.data ?? null}
                        onClose={() => navigate(VIEW.INSPECCIONES)}
                      />
                    </Suspense>
                  )}
                </section>
              )}
              {isCoordinator && (
                <section className="ds-export" id="exportar">
                  <div>
                    <strong>La información es de tu asociación.</strong>
                    <p>
                      Descarga los datos cuando los necesites. Las fotografías
                      están disponibles en cada inspección.
                    </p>
                  </div>
                  <a
                    href={`/api/v1/exports/parcels.geojson?associationId=${associationId}`}
                    download
                  >
                    Exportar parcelas
                  </a>
                  <a
                    href={`/api/v1/exports/inspections.csv?associationId=${associationId}`}
                    download
                  >
                    Exportar inspecciones
                  </a>
                </section>
              )}
              <footer className="ds-footer">
                CHIRA OS <span>Guardian · Hecho para el trabajo de campo.</span>
                <span>Las observaciones requieren evaluación agronómica.</span>
                {online && (
                  <button
                    type="button"
                    className="ds-btn ds-btn--ghost"
                    disabled={busy}
                    onClick={() => {
                      void request(
                        '/api/v1/sessions/revoke-others',
                        undefined,
                        { method: 'POST' },
                      )
                        .then(() =>
                          setNotice('Otras sesiones activas cerradas.'),
                        )
                        .catch(() =>
                          setNotice(
                            'No se pudieron cerrar las otras sesiones.',
                          ),
                        );
                    }}
                  >
                    Cerrar otras sesiones
                  </button>
                )}
              </footer>
            </div>
          </div>
        </section>
      </main>
      {selected && (
        <div className="ds-scrim">
          <div
            className="ds-sheet"
            role="dialog"
            aria-modal="true"
            aria-label="Nueva inspección"
          >
            <InspectionForm
              parcel={selected}
              userId={profile.user.id}
              associationId={associationId}
              onCancel={() => setSelected(null)}
              onSaved={() => {
                setSelected(null);
                changed();
                navigate(VIEW.INSPECCIONES);
                setNotice('Inspección guardada en este dispositivo.');
              }}
            />
          </div>
        </div>
      )}
      {(createParcel || editingParcel) && (
        <div className="ds-scrim">
          <div
            className="ds-sheet"
            role="dialog"
            aria-modal="true"
            aria-label={editingParcel ? 'Editar parcela' : 'Registrar parcela'}
          >
            <ParcelForm
              associationId={associationId}
              parcel={editingParcel}
              members={members}
              isCoordinator={!!isCoordinator}
              onCancel={() => {
                setCreateParcel(false);
                setEditingParcel(null);
              }}
              onSaved={() => {
                const wasEdit = editingParcel !== null;
                setCreateParcel(false);
                setEditingParcel(null);
                setNotice(
                  wasEdit ? 'Parcela actualizada.' : 'Parcela registrada.',
                );
                void reload();
              }}
            />
          </div>
        </div>
      )}
      {lightbox && (
        <PhotoLightbox
          url={lightbox.url}
          alt={lightbox.alt}
          onClose={() => setLightbox(null)}
        />
      )}
      {commandOpen && (
        <CommandPalette
          items={commandItems}
          onSelect={runCommand}
          onClose={() => setCommandOpen(false)}
        />
      )}
    </AppShell>
  );
}
