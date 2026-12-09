export const VIEW = {
  PARCELAS: 'parcelas',
  MAPA: 'mapa',
  INSPECCIONES: 'inspecciones',
  REPORTE: 'reporte',
  EJECUTIVO: 'ejecutivo',
} as const;

export type View = (typeof VIEW)[keyof typeof VIEW];

export interface WorkspaceRoute {
  view: View;
  parcelId: string | null;
}

const UUID_PATTERN =
  /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

const REPORT_PATH_PATTERN = /^\/parcelas\/([^/]+)\/reporte\/?$/i;

export function parseLocation(
  pathname: string,
  search: string,
  hash: string,
): WorkspaceRoute | null {
  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const reportMatch = cleanPath.match(REPORT_PATH_PATTERN);
  if (reportMatch?.[1] && UUID_PATTERN.test(reportMatch[1])) {
    return { view: VIEW.REPORTE, parcelId: reportMatch[1] };
  }

  if (cleanPath === '/parcelas') {
    return { view: VIEW.PARCELAS, parcelId: null };
  }
  if (cleanPath === '/inspecciones') {
    return { view: VIEW.INSPECCIONES, parcelId: null };
  }
  if (cleanPath === '/reporte-ejecutivo') {
    return { view: VIEW.EJECUTIVO, parcelId: null };
  }
  if (cleanPath === '/mapa') {
    const params = new URLSearchParams(search);
    const candidate = params.get('parcela');
    const parcelId =
      candidate && UUID_PATTERN.test(candidate) ? candidate : null;
    return { view: VIEW.MAPA, parcelId };
  }

  if (cleanPath === '/') {
    const cleanHash = hash.replace(/^#/, '').toLowerCase();
    if (cleanHash === VIEW.PARCELAS)
      return { view: VIEW.PARCELAS, parcelId: null };
    if (cleanHash === VIEW.MAPA) return { view: VIEW.MAPA, parcelId: null };
    if (cleanHash === VIEW.INSPECCIONES || cleanHash === 'exportar')
      return { view: VIEW.INSPECCIONES, parcelId: null };
  }

  return null;
}

export function formatLocation(route: WorkspaceRoute): string {
  if (route.view === VIEW.REPORTE && route.parcelId) {
    return `/parcelas/${route.parcelId}/reporte`;
  }
  if (route.view === VIEW.MAPA) {
    return route.parcelId ? `/mapa?parcela=${route.parcelId}` : '/mapa';
  }
  if (route.view === VIEW.EJECUTIVO) {
    return '/reporte-ejecutivo';
  }
  if (route.view === VIEW.INSPECCIONES) {
    return '/inspecciones';
  }
  return '/parcelas';
}
