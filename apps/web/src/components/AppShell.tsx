import { useEffect, useState, type ReactNode } from 'react';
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
  sunlight?: boolean;
  onNavigate: (view: View) => void;
  onAssociationChange: (associationId: string) => void;
  onLogout: () => void;
  onOpenCommandPalette?: () => void;
  onToggleSunlight?: () => void;
  children: ReactNode;
}

const PAGE_TITLES: Record<View, string> = {
  [VIEW.MAPA]: 'Mapa',
  [VIEW.INSPECCIONES]: 'Revisión',
  [VIEW.REPORTE]: 'Reporte',
  [VIEW.EJECUTIVO]: 'Informe ejecutivo',
  [VIEW.PARCELAS]: 'Parcelas',
};

function useIsDesktop(): boolean {
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : true,
  );
  useEffect(() => {
    const query = window.matchMedia('(min-width: 1024px)');
    const onChange = () => setIsDesktop(query.matches);
    onChange();
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return isDesktop;
}

export function AppShell({
  profile,
  associationId,
  isCoordinator,
  view,
  online,
  busy,
  notice,
  sunlight = false,
  onNavigate,
  onAssociationChange,
  onLogout,
  onOpenCommandPalette,
  onToggleSunlight,
  children,
}: AppShellProps) {
  const isDesktop = useIsDesktop();
  const [collapsed, setCollapsed] = useState(false);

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
    <div
      className="ds-shell"
      data-sidebar-collapsed={isDesktop && collapsed ? 'true' : undefined}
    >
      {isDesktop && (
        <aside className="ds-rail" aria-label="Barra lateral">
          <div className="ds-rail-top">
            <a
              className="ds-rail-brand"
              href="/parcelas"
              aria-label="CHIRA OS"
              onClick={(event) =>
                handleLink(
                  event,
                  isCoordinator ? VIEW.INSPECCIONES : VIEW.PARCELAS,
                )
              }
            >
              <span className="ds-rail-mark">
                <img src="/icon.svg" alt="" />
              </span>
              {!collapsed && (
                <span className="ds-rail-wordmark">
                  CHIRA <b>OS</b>
                </span>
              )}
            </a>
            <button
              type="button"
              className="ds-rail-toggle"
              aria-label={
                collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'
              }
              title={
                collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'
              }
              aria-expanded={!collapsed}
              onClick={() => setCollapsed((prev) => !prev)}
            >
              <Icon name="panelLeft" size={16} />
            </button>
          </div>

          {onOpenCommandPalette && (
            <button
              type="button"
              className="ds-rail-cmd"
              aria-label="Abrir paleta de comandos"
              title="Buscar o ejecutar (Ctrl+K)"
              onClick={onOpenCommandPalette}
            >
              <Icon name="search" size={15} />
              {!collapsed && (
                <>
                  <span>Buscar…</span>
                  <kbd>⌘K</kbd>
                </>
              )}
            </button>
          )}

          {!collapsed && profile.memberships.length > 1 && (
            <label className="ds-rail-select">
              <span>Asociación</span>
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
              {!collapsed && <span>Mis parcelas</span>}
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
              {!collapsed && <span>Inspecciones</span>}
            </a>
            <a
              className="ds-rail-item"
              href="/mapa"
              title="Mapa"
              aria-label="Mapa"
              aria-current={view === VIEW.MAPA ? 'page' : undefined}
              onClick={(event) => handleLink(event, VIEW.MAPA)}
            >
              <Icon name="map" />
              {!collapsed && <span>Mapa</span>}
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
                {!collapsed && <span>Exportar</span>}
              </a>
            )}
          </nav>

          <div className="ds-rail-bottom">
            {onToggleSunlight && (
              <button
                type="button"
                className={
                  sunlight ? 'ds-rail-sunlight is-active' : 'ds-rail-sunlight'
                }
                aria-pressed={sunlight}
                aria-label="Modo Sol Directo"
                title="Alto contraste para sol directo"
                onClick={onToggleSunlight}
              >
                <Icon name="sun" size={14} />
                {!collapsed && (
                  <span>{sunlight ? 'Sol directo: ON' : 'Modo sol'}</span>
                )}
              </button>
            )}
            <div className="ds-rail-status">
              <span
                className={`ds-rail-chip ${online ? 'is-online' : 'is-offline'}`}
                title={online ? 'Con conexión' : 'Sin conexión'}
              >
                <Icon name={online ? 'online' : 'offline'} size={13} />
                {!collapsed && (
                  <span>{online ? 'Con conexión' : 'Sin conexión'}</span>
                )}
              </span>
              {!collapsed && (
                <span className="ds-rail-chip is-demo">Demostración</span>
              )}
            </div>

            <div className="ds-rail-account">
              <span className="ds-avatar" aria-hidden="true">
                {initials}
              </span>
              {!collapsed && (
                <div className="ds-rail-user">
                  <strong title={profile.user.name}>{profile.user.name}</strong>
                  <span>{isCoordinator ? 'Coordinador' : 'Técnico'}</span>
                </div>
              )}
              <button
                type="button"
                className="ds-rail-logout"
                aria-label="Salir"
                title="Salir"
                onClick={onLogout}
                disabled={busy}
              >
                <Icon name="logout" size={16} />
                {!collapsed && <span className="sr-only">Salir</span>}
              </button>
            </div>
          </div>
        </aside>
      )}

      <div className="ds-main">
        {!isDesktop && (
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
                    onChange={(event) =>
                      onAssociationChange(event.target.value)
                    }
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
        )}

        {notice && (
          <div role="status" className="notice ds-notice">
            {notice}
          </div>
        )}
        {children}

        {!isDesktop && (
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
        )}
      </div>
    </div>
  );
}
