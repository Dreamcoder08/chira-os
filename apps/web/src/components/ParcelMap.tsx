import { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type {
  Inspection,
  Parcel,
  Polygon,
} from '../../../../packages/contracts/src/schemas.ts';
import {
  INCIDENCE_BAND,
  INCIDENCE_COLOR,
  INCIDENCE_LABEL,
  buildClosedPolygon,
  estimatePolygonHectares,
  parcelMapData,
} from '../lib/map-layers.ts';
import { Icon } from './icons.tsx';

maplibregl.setWorkerUrl(workerUrl);

const PAPER = '#efebdf';
const INK = '#0f1a16';
const LIME = '#b7f171';
const STEP_DEGREES = 0.009; // ~1 km of latitude

function framePadding() {
  if (!window.matchMedia('(min-width: 1024px)').matches) {
    return { top: 72, bottom: 120, left: 96, right: 124 };
  }
  const dock = document.querySelector('.ds-dock');
  const dockHeight = dock?.getBoundingClientRect().height ?? 0;
  return {
    top: 104,
    bottom: Math.round(dockHeight) + 56,
    left: 132,
    right: 372,
  };
}

type LineGeometry = { type: 'LineString'; coordinates: [number, number][] };
type Lines = {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    geometry: LineGeometry;
    properties: { major: boolean };
  }[];
};

function grid(parcels: Parcel[]): Lines {
  const lngs = parcels.map(
    (parcel) => parcel.location.coordinates[0] ?? -80.65,
  );
  const lats = parcels.map((parcel) => parcel.location.coordinates[1] ?? -4.84);
  const centreLat = lats.length
    ? (Math.min(...lats) + Math.max(...lats)) / 2
    : -4.84;
  const centreLng = lngs.length
    ? (Math.min(...lngs) + Math.max(...lngs)) / 2
    : -80.65;
  const stepLat = STEP_DEGREES;
  const stepLng = STEP_DEGREES / Math.cos((centreLat * Math.PI) / 180);
  const span = 48;
  const minLat = (lats.length ? Math.min(...lats) : centreLat) - stepLat * span;
  const maxLat = (lats.length ? Math.max(...lats) : centreLat) + stepLat * span;
  const minLng = (lngs.length ? Math.min(...lngs) : centreLng) - stepLng * span;
  const maxLng = (lngs.length ? Math.max(...lngs) : centreLng) + stepLng * span;
  const features: Lines['features'] = [];
  let index = 0;
  for (
    let lat = Math.ceil(minLat / stepLat) * stepLat;
    lat <= maxLat;
    lat += stepLat
  ) {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [minLng, lat],
          [maxLng, lat],
        ],
      },
      properties: { major: index++ % 5 === 0 },
    });
  }
  for (
    let lng = Math.ceil(minLng / stepLng) * stepLng;
    lng <= maxLng;
    lng += stepLng
  ) {
    features.push({
      type: 'Feature',
      geometry: {
        type: 'LineString',
        coordinates: [
          [lng, minLat],
          [lng, maxLat],
        ],
      },
      properties: { major: index++ % 5 === 0 },
    });
  }
  return { type: 'FeatureCollection', features };
}

function selectedFeature(parcel?: Parcel) {
  return {
    type: 'FeatureCollection' as const,
    features: parcel
      ? [
          {
            type: 'Feature' as const,
            geometry: {
              type: 'Point' as const,
              coordinates: parcel.location.coordinates as [number, number],
            },
            properties: { id: parcel.id },
          },
        ]
      : [],
  };
}

function draftFeature(vertices: [number, number][]) {
  const polygon = buildClosedPolygon(vertices);
  const features: {
    type: 'Feature';
    geometry: Polygon | { type: 'Point'; coordinates: [number, number] };
    properties: Record<string, never>;
  }[] = vertices.map((coord) => ({
    type: 'Feature',
    geometry: { type: 'Point', coordinates: coord },
    properties: {},
  }));
  if (polygon) {
    features.unshift({
      type: 'Feature',
      geometry: polygon,
      properties: {},
    });
  }
  return { type: 'FeatureCollection' as const, features };
}

interface ParcelMapProps {
  parcels: Parcel[];
  inspections?: Inspection[];
  activeId?: string;
  onSelectParcel?: (parcelId: string) => void;
  onSaveBoundary?: (
    parcelId: string,
    boundary: Polygon,
    estimatedHectares: number,
  ) => Promise<void>;
}

export default function ParcelMap({
  parcels,
  inspections = [],
  activeId,
  onSelectParcel,
  onSaveBoundary,
}: ParcelMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<maplibregl.Map | null>(null);
  const [readyParcels, setReadyParcels] = useState<Parcel[] | null>(null);
  const [gpsPoint, setGpsPoint] = useState<[number, number] | null>(null);
  const [gpsMessage, setGpsMessage] = useState('');
  const [drawing, setDrawing] = useState(false);
  const [vertices, setVertices] = useState<[number, number][]>([]);
  const [savingBoundary, setSavingBoundary] = useState(false);

  const drawingRef = useRef(drawing);
  drawingRef.current = drawing;
  const selectRef = useRef(onSelectParcel);
  selectRef.current = onSelectParcel;
  const active = useRef<Parcel | undefined>(undefined);
  active.current = parcels.find((parcel) => parcel.id === activeId);

  const mapData = parcelMapData(parcels, inspections);

  useEffect(() => {
    if (!container.current) return;
    const instance = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {
          grid: { type: 'geojson', data: grid(parcels) },
          polygons: { type: 'geojson', data: mapData.polygons },
          parcels: { type: 'geojson', data: mapData.points },
          selected: { type: 'geojson', data: selectedFeature(active.current) },
          gps: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
          draft: {
            type: 'geojson',
            data: { type: 'FeatureCollection', features: [] },
          },
        },
        layers: [
          {
            id: 'background',
            type: 'background',
            paint: { 'background-color': PAPER },
          },
          {
            id: 'grid-minor',
            type: 'line',
            source: 'grid',
            filter: ['==', ['get', 'major'], false],
            paint: {
              'line-color': INK,
              'line-opacity': 0.06,
              'line-width': 1,
            },
          },
          {
            id: 'grid-major',
            type: 'line',
            source: 'grid',
            filter: ['==', ['get', 'major'], true],
            paint: {
              'line-color': INK,
              'line-opacity': 0.14,
              'line-width': 1,
            },
          },
          {
            id: 'parcel-polygons-fill',
            type: 'fill',
            source: 'polygons',
            paint: {
              'fill-color': ['get', 'color'],
              'fill-opacity': 0.24,
            },
          },
          {
            id: 'parcel-polygons-outline',
            type: 'line',
            source: 'polygons',
            paint: {
              'line-color': ['get', 'color'],
              'line-width': 2,
            },
          },
          {
            id: 'parcel-field',
            type: 'circle',
            source: 'parcels',
            paint: {
              'circle-radius': [
                'interpolate',
                ['linear'],
                ['zoom'],
                10,
                14,
                13,
                34,
                16,
                72,
              ],
              'circle-color': ['get', 'color'],
              'circle-opacity': 0.12,
              'circle-stroke-color': ['get', 'color'],
              'circle-stroke-opacity': 0.35,
              'circle-stroke-width': 1,
            },
          },
          {
            id: 'parcel-dot',
            type: 'circle',
            source: 'parcels',
            paint: {
              'circle-radius': 7,
              'circle-color': ['get', 'color'],
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 2,
            },
          },
          {
            id: 'selected-ring',
            type: 'circle',
            source: 'selected',
            paint: {
              'circle-radius': 13,
              'circle-color': 'transparent',
              'circle-stroke-color': INK,
              'circle-stroke-width': 2.5,
            },
          },
          {
            id: 'selected-dot',
            type: 'circle',
            source: 'selected',
            paint: { 'circle-radius': 6, 'circle-color': LIME },
          },
          {
            id: 'draft-fill',
            type: 'fill',
            source: 'draft',
            filter: ['==', '$type', 'Polygon'],
            paint: { 'fill-color': '#1f5c43', 'fill-opacity': 0.25 },
          },
          {
            id: 'draft-line',
            type: 'line',
            source: 'draft',
            filter: ['==', '$type', 'Polygon'],
            paint: {
              'line-color': '#1f5c43',
              'line-width': 2,
              'line-dasharray': [2, 2],
            },
          },
          {
            id: 'draft-vertex',
            type: 'circle',
            source: 'draft',
            filter: ['==', '$type', 'Point'],
            paint: {
              'circle-radius': 5,
              'circle-color': LIME,
              'circle-stroke-color': INK,
              'circle-stroke-width': 2,
            },
          },
          {
            id: 'gps-halo',
            type: 'circle',
            source: 'gps',
            paint: {
              'circle-radius': 18,
              'circle-color': '#2563eb',
              'circle-opacity': 0.18,
            },
          },
          {
            id: 'gps-dot',
            type: 'circle',
            source: 'gps',
            paint: {
              'circle-radius': 6,
              'circle-color': '#2563eb',
              'circle-stroke-color': '#ffffff',
              'circle-stroke-width': 2,
            },
          },
        ],
      },
      center: (parcels[0]?.location.coordinates as [number, number]) ?? [
        -80.65, -4.84,
      ],
      zoom: 12,
      minZoom: 9,
      maxZoom: 18,
      attributionControl: false,
    });
    map.current = instance;
    instance.on('load', () => frame());
    instance.once('idle', () => setReadyParcels(parcels));

    instance.on('click', (event) => {
      if (drawingRef.current) {
        setVertices((prev) => [
          ...prev,
          [
            Number(event.lngLat.lng.toFixed(6)),
            Number(event.lngLat.lat.toFixed(6)),
          ],
        ]);
        return;
      }
      const hit = instance.queryRenderedFeatures(event.point, {
        layers: ['parcel-dot', 'parcel-polygons-fill'],
      })[0];
      const hitId = hit?.properties?.id;
      if (typeof hitId === 'string') {
        selectRef.current?.(hitId);
      }
    });

    for (const parcel of parcels) {
      const label = document.createElement('span');
      label.className = 'ds-map-label';
      label.textContent = parcel.name;
      label.onclick = () => {
        if (!drawingRef.current) selectRef.current?.(parcel.id);
      };
      new maplibregl.Marker({ element: label, offset: [0, -18] })
        .setLngLat(parcel.location.coordinates as [number, number])
        .addTo(instance);
    }

    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(container.current);

    return () => {
      observer.disconnect();
      map.current = null;
      instance.remove();
    };
    // Map instance rebuilds when parcel set changes; inspection incidence updates
    // flow through setData below without recreating WebGL context.
  }, [parcels]);

  useEffect(() => {
    const polySource = map.current?.getSource('polygons') as
      maplibregl.GeoJSONSource | undefined;
    const pointSource = map.current?.getSource('parcels') as
      maplibregl.GeoJSONSource | undefined;
    polySource?.setData(mapData.polygons);
    pointSource?.setData(mapData.points);
  }, [mapData.points, mapData.polygons]);

  useEffect(() => {
    const source = map.current?.getSource('selected') as
      maplibregl.GeoJSONSource | undefined;
    source?.setData(selectedFeature(active.current));
  }, [activeId, parcels]);

  useEffect(() => {
    const source = map.current?.getSource('draft') as
      maplibregl.GeoJSONSource | undefined;
    source?.setData(draftFeature(vertices));
  }, [vertices]);

  useEffect(() => {
    const source = map.current?.getSource('gps') as
      maplibregl.GeoJSONSource | undefined;
    source?.setData({
      type: 'FeatureCollection',
      features: gpsPoint
        ? [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: gpsPoint },
              properties: {},
            },
          ]
        : [],
    });
  }, [gpsPoint]);

  const [scale, setScale] = useState<{ label: string; width: number }>({
    label: '1 km',
    width: 60,
  });

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const steps = [100, 200, 500, 1000, 2000, 5000];
    const update = () => {
      const zoom = instance.getZoom();
      const lat = instance.getCenter().lat;
      const metresPerPixel =
        (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
      const metres =
        [...steps].reverse().find((s) => s / metresPerPixel <= 120) ??
        steps[0]!;
      setScale({
        label: metres >= 1000 ? `${metres / 1000} km` : `${metres} m`,
        width: Math.round(metres / metresPerPixel),
      });
    };
    update();
    instance.on('move', update);
    return () => {
      instance.off('move', update);
    };
  }, []);

  function frame() {
    const instance = map.current;
    if (!instance || parcels.length === 0) return;
    const lngs = parcels.map(
      (parcel) => parcel.location.coordinates[0] ?? -80.65,
    );
    const lats = parcels.map(
      (parcel) => parcel.location.coordinates[1] ?? -4.84,
    );
    const padding = framePadding();
    const spread = Math.max(
      Math.max(...lngs) - Math.min(...lngs),
      Math.max(...lats) - Math.min(...lats),
    );
    if (spread < 1e-6) {
      instance.easeTo({
        center: [Math.min(...lngs), Math.min(...lats)],
        zoom: 13.4,
        padding,
        duration: 400,
      });
      return;
    }
    instance.fitBounds(
      [
        [Math.min(...lngs), Math.min(...lats)],
        [Math.max(...lngs), Math.max(...lats)],
      ],
      { padding, maxZoom: 15, duration: 400 },
    );
  }

  function locateMe() {
    if (!('geolocation' in navigator)) {
      setGpsMessage('GPS no disponible en este dispositivo.');
      return;
    }
    setGpsMessage('Buscando GPS…');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords: [number, number] = [
          position.coords.longitude,
          position.coords.latitude,
        ];
        setGpsPoint(coords);
        setGpsMessage(`GPS ±${Math.round(position.coords.accuracy)} m`);
        map.current?.easeTo({ center: coords, zoom: 15, duration: 500 });
      },
      () => setGpsMessage('No se pudo obtener la ubicación.'),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }

  const draftPolygon = buildClosedPolygon(vertices);
  const draftHectares = draftPolygon
    ? estimatePolygonHectares(draftPolygon)
    : 0;

  async function savePolygon() {
    if (!activeId || !draftPolygon || !onSaveBoundary) return;
    setSavingBoundary(true);
    try {
      await onSaveBoundary(
        activeId,
        draftPolygon,
        Number(draftHectares.toFixed(3)),
      );
      setDrawing(false);
      setVertices([]);
    } finally {
      setSavingBoundary(false);
    }
  }

  return (
    <div className="ds-map-frame">
      <div
        className="ds-map-canvas"
        ref={container}
        aria-label="Mapa de ubicación de parcelas"
        aria-busy={readyParcels !== parcels}
      />
      <div
        className="ds-map-legend"
        aria-label="Leyenda de incidencia observada"
      >
        {(
          [
            INCIDENCE_BAND.UNMEASURED,
            INCIDENCE_BAND.LOW,
            INCIDENCE_BAND.MODERATE,
            INCIDENCE_BAND.HIGH,
          ] as const
        ).map((band) => (
          <span key={band} className="ds-map-legend-item">
            <i style={{ background: INCIDENCE_COLOR[band] }} />
            {INCIDENCE_LABEL[band]}
          </span>
        ))}
        {gpsMessage && <span className="ds-map-gps-status">{gpsMessage}</span>}
      </div>
      {drawing && activeId && (
        <div className="ds-map-draw-bar" role="status">
          <span>
            Trazando perímetro ({vertices.length} vértices
            {draftPolygon ? ` · ~${draftHectares.toFixed(2)} ha` : ''})
          </span>
          <button
            type="button"
            className="ds-btn ds-btn--ghost"
            onClick={() => setVertices((prev) => prev.slice(0, -1))}
            disabled={vertices.length === 0 || savingBoundary}
          >
            Deshacer
          </button>
          <button
            type="button"
            className="ds-btn ds-btn--ghost"
            onClick={() => {
              setDrawing(false);
              setVertices([]);
            }}
            disabled={savingBoundary}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="ds-btn ds-btn--primary"
            onClick={() => void savePolygon()}
            disabled={!draftPolygon || savingBoundary}
          >
            {savingBoundary ? 'Guardando…' : 'Guardar perímetro'}
          </button>
        </div>
      )}
      <div className="ds-map-scale" aria-hidden>
        <span className="ds-map-scale-bar" style={{ width: scale.width }} />
        <span>{scale.label}</span>
      </div>
      <div className="ds-map-controls">
        <button
          type="button"
          className="ds-map-control"
          aria-label="Acercar el mapa"
          onClick={() => map.current?.zoomIn()}
        >
          <Icon name="plus" size={16} />
        </button>
        <button
          type="button"
          className="ds-map-control"
          aria-label="Alejar el mapa"
          onClick={() => map.current?.zoomOut()}
        >
          <Icon name="minus" size={16} />
        </button>
        <button
          type="button"
          className="ds-map-control"
          aria-label="Encuadrar las parcelas"
          onClick={frame}
        >
          <Icon name="parcels" size={16} />
        </button>
        <button
          type="button"
          className="ds-map-control"
          aria-label="Mi ubicación GPS"
          title="Mi ubicación GPS"
          onClick={locateMe}
        >
          <Icon name="locate" size={16} />
        </button>
        {activeId && onSaveBoundary && (
          <button
            type="button"
            className="ds-map-control"
            aria-label="Trazar perímetro de la parcela"
            title="Trazar perímetro"
            aria-pressed={drawing}
            onClick={() => {
              setDrawing((prev) => !prev);
              setVertices([]);
            }}
          >
            <Icon name="polygon" size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
