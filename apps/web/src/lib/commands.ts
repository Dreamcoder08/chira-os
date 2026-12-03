import type { Parcel } from '../../../../packages/contracts/src/schemas.ts';

export const COMMAND_GROUP = {
  NAVIGATION: 'Navegación',
  ACTIONS: 'Acciones',
  PARCELS: 'Parcelas',
} as const;

export type CommandGroup = (typeof COMMAND_GROUP)[keyof typeof COMMAND_GROUP];

export interface CommandItem {
  id: string;
  group: CommandGroup;
  title: string;
  subtitle: string;
  keywords: string;
  shortcut?: string;
}

export interface BuildCommandsInput {
  parcels: Parcel[];
  isCoordinator: boolean;
  sunlight: boolean;
  online: boolean;
}

export function buildCommandItems(input: BuildCommandsInput): CommandItem[] {
  const items: CommandItem[] = [
    {
      id: 'nav:parcelas',
      group: COMMAND_GROUP.NAVIGATION,
      title: 'Ir a Mis parcelas',
      subtitle: 'Lista de parcelas y trabajo pendiente',
      keywords: 'parcelas lista campo trabajo',
      shortcut: 'Alt+1',
    },
    {
      id: 'nav:inspecciones',
      group: COMMAND_GROUP.NAVIGATION,
      title: input.isCoordinator
        ? 'Ir a Revisión de campo'
        : 'Ir a Inspecciones',
      subtitle: 'Registros, borradores y panel agronómico',
      keywords: 'inspecciones revision cola seguimiento',
      shortcut: 'Alt+2',
    },
    {
      id: 'nav:mapa',
      group: COMMAND_GROUP.NAVIGATION,
      title: 'Ir al Mapa agronómico',
      subtitle: 'Polígonos, incidencia observada y GPS',
      keywords: 'mapa gps poligonos ubicacion',
      shortcut: 'Alt+3',
    },
    {
      id: 'toggle:sunlight',
      group: COMMAND_GROUP.ACTIONS,
      title: input.sunlight
        ? 'Desactivar modo Sol Directo'
        : 'Activar modo Sol Directo (alto contraste)',
      subtitle: 'Contraste reforzado para lectura bajo sol intenso en campo',
      keywords: 'sol directo contraste campo piura brillo visibilidad',
    },
  ];

  if (input.online) {
    items.push({
      id: 'action:sync',
      group: COMMAND_GROUP.ACTIONS,
      title: 'Sincronizar ahora',
      subtitle: 'Enviar borradores pendientes y actualizar parcelas',
      keywords: 'sincronizar sync subir actualizar offline',
    });
    items.push({
      id: 'action:new-parcel',
      group: COMMAND_GROUP.ACTIONS,
      title: 'Registrar nueva parcela',
      subtitle: 'Dar de alta una parcela con coordenadas GPS',
      keywords: 'nueva parcela crear registrar',
    });
  }

  for (const parcel of input.parcels) {
    items.push({
      id: `parcel:map:${parcel.id}`,
      group: COMMAND_GROUP.PARCELS,
      title: `Ver ${parcel.name} en el mapa`,
      subtitle: `${parcel.producerName} · ${parcel.hectares} ha · ${parcel.crop}`,
      keywords: `${parcel.name} ${parcel.producerName} ${parcel.crop} mapa`,
    });
    items.push({
      id: `parcel:inspect:${parcel.id}`,
      group: COMMAND_GROUP.PARCELS,
      title: `Nueva inspección en ${parcel.name}`,
      subtitle: `Registrar visita para ${parcel.producerName}`,
      keywords: `${parcel.name} ${parcel.producerName} inspeccion visita`,
    });
    items.push({
      id: `parcel:report:${parcel.id}`,
      group: COMMAND_GROUP.PARCELS,
      title: `Reporte imprimible · ${parcel.name}`,
      subtitle: `Abrir hoja de historial para ${parcel.producerName}`,
      keywords: `${parcel.name} ${parcel.producerName} reporte imprimir pdf`,
    });
  }

  return items;
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();
}

export function filterCommands(
  items: CommandItem[],
  query: string,
): CommandItem[] {
  const needle = normalize(query);
  if (!needle) return items.slice(0, 12);
  const terms = needle.split(/\s+/).filter(Boolean);
  return items
    .filter((item) => {
      const haystack = normalize(
        `${item.title} ${item.subtitle} ${item.keywords} ${item.group}`,
      );
      return terms.every((term) => haystack.includes(term));
    })
    .slice(0, 12);
}
