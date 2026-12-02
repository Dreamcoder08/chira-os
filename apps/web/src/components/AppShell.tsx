import type { ReactNode } from 'react';
import type { Profile } from '../lib/offline.ts';
import { VIEW, type View } from '../lib/router.ts';
import { Icon } from './icons.tsx';

interface AppShellProps {
  profile: Profile;
  associationId: string;
  isCoordinator: boolean;
  view: View;
  online: boolean;
  busy: boolean;
  notice: string;
  onNavigate: (view: View) => void;
  onAssociationChange: (associationId: string) => void;
  onLogout: () => void;
  children: ReactNode;
}

const PAGE_TITLES: Record<View, string> = {
  [VIEW.MAPA]: 'Mapa',
  [VIEW.INSPECCIONES]: 'Revisión',
  [VIEW.REPORTE]: 'Reporte',
  [VIEW.PARCELAS]: 'Parcelas',
};

export function AppShell({
  profile,
  associationId,
  isCoordinator,
  view,
  online,
  busy,
  notice,
  onNavigate,
  onAssociationChange,
  onLogout,
  children,
}: AppShellProps) {
  const initials = profile.user.name
    .split(' ')
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');

  const handleLink = (
    event: React.MouseEvent<HTMLAnchorElement>,
    target: View,
  ) => {
    event.preventDefault();
    onNavigate(target);
  };

  return (
    <div className="ds-shell">
      <aside className="ds-rail">
        <a
          className="ds-rail-brand"
          href="/parcelas"
          aria-label="CHIRA OS"
          onClick={(event) =>
            handleLink(event, isCoordinator ? VIEW.INSPECCIONES : VIEW.PARCELAS)
          }
        >
          <img src="/icon.svg" alt="" />
        </a>
        <nav className="ds-rail-nav" aria-label="Principal">
          <a
            className="ds-rail-item"
            href="/parcelas"
            title="Mis parcelas"
            aria-label="Mis parcelas"
            aria-current={view === VIEW.PARCELAS ? 'page' : undefined}
            onClick={(event) => handleLink(event, VIEW.PARCELAS)}
          >
            <Icon name="parcels" />
            <span>Mis parcelas</span>
          </a>
          <a
            className="ds-rail-item"
            href="/inspecciones"
            title="Inspecciones"
            aria-label="Inspecciones"
            aria-current={view === VIEW.INSPECCIONES ? 'page' : undefined}
            onClick={(event) => handleLink(event, VIEW.INSPECCIONES)}
          >
            <Icon name="inspections" />
            <span>Inspecciones</span>
          </a>
          <a
            className="ds-rail-item"
            href="/mapa"
            aria-current={view === VIEW.MAPA ? 'page' : undefined}
            onClick={(event) => handleLink(event, VIEW.MAPA)}
          >
            <Icon name="map" />
            <span>Mapa</span>
          </a>
          {isCoordinator && (
            <a
              className="ds-rail-item"
              href="/inspecciones#exportar"
              title="Exportar"
              aria-label="Exportar"
              onClick={(event) => handleLink(event, VIEW.INSPECCIONES)}
            >
              <Icon name="export" />
              <span>Exportar</span>
            </a>
          )}
        </nav>
        <div className="ds-rail-bottom">
          <span className="ds-avatar" aria-hidden="true">
            {initials}
          </span>
        </div>
      </aside>
      <div className="ds-main">
        <header className="ds-topbar">
          <div className="ds-context">
            <img className="ds-context-mark" src="/icon.svg" alt="" />
            <span className="ds-context-name">
              CHIRA <b>OS</b>
            </span>
            <span className="ds-context-sep" aria-hidden="true">
              /
            </span>
            <span className="ds-context-page">{PAGE_TITLES[view]}</span>
          </div>
          <div className="ds-status">
            {profile.memberships.length > 1 && (
              <label className="ds-pill ds-pill--select">
                <span className="ds-pill-label">Asociación</span>
                <select
                  value={associationId}
                  disabled={busy}
                  onChange={(event) => onAssociationChange(event.target.value)}
                >
                  {profile.memberships.map((membership, index) => (
                    <option
                      key={membership.associationId}
                      value={membership.associationId}
                    >
                      Asociación {index + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <span
              className={`ds-chip ${online ? 'ds-chip--online' : 'ds-chip--offline'}`}
            >
              <Icon name={online ? 'online' : 'offline'} size={14} />
              {online ? 'Con conexión' : 'Sin conexión'}
            </span>
            <span className="ds-chip ds-chip--warn">Demostración</span>
            <span className="ds-user" title={profile.user.name}>
              {profile.user.name}
            </span>
            <button
              className="ds-btn ds-btn--ghost"
              onClick={onLogout}
              disabled={busy}
            >
              Salir
            </button>
          </div>
        </header>
        {notice && (
          <div role="status" className="notice ds-notice">
            {notice}
          </div>
        )}
        {children}
        <nav className="ds-tabbar" aria-label="Navegación">
          <button
            type="button"
            className="ds-tabbar-item"
            aria-current={view === VIEW.PARCELAS ? 'page' : undefined}
            onClick={() => onNavigate(VIEW.PARCELAS)}
          >
            <Icon name="list" />
            Parcelas
          </button>
          <button
            type="button"
            className="ds-tabbar-item"
            aria-current={view === VIEW.MAPA ? 'page' : undefined}
            onClick={() => onNavigate(VIEW.MAPA)}
          >
            <Icon name="map" />
            Mapa
          </button>
          <button
            type="button"
            className="ds-tabbar-item"
            aria-current={view === VIEW.INSPECCIONES ? 'page' : undefined}
            onClick={() => onNavigate(VIEW.INSPECCIONES)}
          >
            <Icon name="inspections" />
            Revisión
          </button>
        </nav>
      </div>
    </div>
  );
}
