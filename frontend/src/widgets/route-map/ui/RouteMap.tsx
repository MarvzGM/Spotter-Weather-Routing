// The map (plan T7; parts 1, 6, 7 of the approved boards). MapLibre GL on OpenFreeMap vector tiles through
// react-map-gl. Route lines are drawn by the GPU from one GeoJSON source: each route cut into legs by checkpoint
// level, the selected one thick over a halo, the others thin. Colours are read from tokens.css (MA5), so light/dark
// and every hue stay in one place. Bubbles (time, tag, traffic) select a route; so does tapping its line.
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import type { CanvasSource } from 'maplibre-gl';
import { useEffect, useMemo, useRef, useState } from 'react';
import Map, { GeolocateControl, Layer, Marker, Source, type GeolocateControlInstance, type MapRef } from 'react-map-gl/maplibre';
import { Icon, Switch } from '../../../shared/ui';
import {
  LEVELS, LEVEL_WORD, TRAFFIC_WORD, boundsOf, bubblePoint, formatDuration, frameTime, hourLabel, mileAt, pointAtMile,
  routeLegs, routeTags, trafficOf, type Heatmap, type Level, type Route, type Traffic,
} from '../../../entities/trip';
import { SOFTEN, drawFrame, hatchTile, heatLayout } from '../model/heatCanvas';
import { isOfflineFetchError } from '../model/mapErrors';

// MapLibre 6 looks for its worker next to its own module; a bundle moves that module, so the build emits the worker
// as its own same-origin file and MapLibre is told where it is (CSP: worker-src 'self'). MapLibre itself is loaded
// through react-map-gl's mapLib promise, so it stays its own chunk (AC14).
const mapLib = import('maplibre-gl').then((m) => { m.setWorkerUrl(workerUrl); return m; });

export type ColorMode = 'light' | 'dark';

export interface RouteMapProps {
  routes: Route[];
  recommendedId: string | null;
  selectedId: string | null;
  onSelect: (id: string) => void;
  mode: ColorMode;
  /** Space the panels cover right now (read when the routes are fitted), so the routes stay in view. */
  fitPadding: () => { top: number; right: number; bottom: number; left: number };
  /** The plan's weather frames, decoded once, and the hour shown; null before a plan. */
  heat?: { heatmap: Heatmap; frames: Uint8Array[]; hour: number } | null;
  /** "Weather over time (0–48 h)" in Layers. */
  heatOn?: boolean;
  onHeatOn?: (on: boolean) => void;
  /** Drive mode (T8b): follow the driver with MapLibre's GeolocateControl and show the dot snapped to the route. */
  drive?: {
    /** The driver's point on the route ([lon, lat]), once known. */
    you: [number, number] | null;
    onPosition: (lon: number, lat: number) => void;
    onLocationError: (code: number) => void;
  } | null;
}

/** The heat sits under the routes as a tint (calm by default), never as solid colour that hides the map. */
const HEAT_OPACITY = 0.55;

const STYLE: Record<ColorMode, string> = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};
const US_VIEW = { longitude: -96, latitude: 38.5, zoom: 3.4 };
const TRAFFIC_ROLE: Record<Traffic, string> = { free: '--traffic-free', slow: '--traffic-slow', heavy: '--traffic-heavy' };
const LEVEL_ROLE = (l: Level | 'no_forecast') => (l === 'no_forecast' ? '--color-text-muted' : `--risk-${l === 'no_travel' ? 'notravel' : l}`);

/** The token values the map paints with, read for the current mode. */
function readPaint(mode: ColorMode) {
  void mode; // re-read whenever the mode changes (data-theme on <html> already switched)
  const css = getComputedStyle(document.documentElement);
  const v = (name: string) => css.getPropertyValue(name).trim();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const px = (name: string) => (parseFloat(v(name)) || 0) * (v(name).endsWith('rem') ? rem : 1);
  return {
    color: (role: string) => v(role) || v('--color-text-muted'),
    halo: v('--route-halo'),
    width: px('--route-width') || 6,
    thin: px('--route-width-thin') || 4,
  };
}

export default function RouteMap({
  routes, recommendedId, selectedId, onSelect, mode, fitPadding, heat = null, heatOn = false, onHeatOn, drive = null,
}: RouteMapProps) {
  const mapRef = useRef<MapRef>(null);
  const [byTraffic, setByTraffic] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const paint = useMemo(() => readPaint(mode), [mode]);
  const tags = useMemo(() => routeTags(routes, recommendedId), [routes, recommendedId]);

  const lines = useMemo(() => ({
    type: 'FeatureCollection' as const,
    features: routes.flatMap((r) => {
      const traffic = paint.color(TRAFFIC_ROLE[trafficOf(r)]);
      return routeLegs(r).map((leg) => ({
        type: 'Feature' as const,
        properties: {
          routeId: r.id,
          selected: r.id === selectedId ? 1 : 0,
          color: byTraffic ? traffic : paint.color(LEVEL_ROLE(leg.level)),
        },
        geometry: { type: 'LineString' as const, coordinates: leg.coords },
      }));
    }),
  }), [routes, selectedId, byTraffic, paint]);

  // Heat layer (T8): one canvas per plan, redrawn only when the hour, the plan or the colours change, then copied to
  // the map once (the source is paused between redraws, so an idle map does no texture uploads).
  const heatmap = heat?.heatmap ?? null;
  const layout = useMemo(() => (heatmap ? heatLayout(heatmap) : null), [heatmap]);
  const canvas = useMemo(() => {
    if (!layout) return null;
    const el = document.createElement('canvas');
    el.width = layout.width; el.height = layout.height;
    return el;
  }, [layout]);
  const soft = useMemo(() => {
    if (!layout) return null;
    const el = document.createElement('canvas');
    el.width = Math.max(1, Math.ceil(layout.width / SOFTEN)); el.height = Math.max(1, Math.ceil(layout.height / SOFTEN));
    return el.getContext('2d');
  }, [layout]);
  const drawn = useRef('');
  const [mapReady, setMapReady] = useState(false);
  const showHeat = heatOn && !!heat && !!layout && !!canvas;

  // The canvas source is added through the map API (react-map-gl's <Source> has no canvas type). It sits under the
  // route lines, and is added again after a light/dark switch replaces the style.
  useEffect(() => {
    const map = mapRef.current?.getMap();
    if (!map || !mapReady || !showHeat || !layout || !canvas) return;
    const add = () => {
      // isStyleLoaded() is false while any tile is still loading, so it cannot gate this; the style's own layers
      // being present is the real condition (after a light/dark swap they are not, and the next styledata retries).
      if (!map.getLayer('route-lines-other')) return;
      if (!map.getSource('heat')) map.addSource('heat', { type: 'canvas', canvas, coordinates: layout.coordinates, animate: false });
      if (!map.getLayer('heat')) {
        map.addLayer({ id: 'heat', type: 'raster', source: 'heat',
          paint: { 'raster-opacity': HEAT_OPACITY, 'raster-resampling': 'linear', 'raster-fade-duration': 0 } },
        map.getLayer('route-lines-other') ? 'route-lines-other' : undefined);
      }
    };
    add();
    map.on('styledata', add);
    return () => {
      map.off('styledata', add);
      if (map.getLayer('heat')) map.removeLayer('heat');
      if (map.getSource('heat')) map.removeSource('heat');
      drawn.current = '';
    };
  }, [mapReady, showHeat, layout, canvas]);

  useEffect(() => {
    if (!showHeat || !heat || !layout || !canvas) return;
    const key = `${heat.hour}|${mode}|${heat.frames.length}|${layout.width}`;
    if (drawn.current === key) return;
    const ctx = canvas.getContext('2d');
    const frame = heat.frames[heat.hour];
    if (!ctx || !soft || !frame) return;
    drawn.current = key;
    const hatch = ctx.createPattern(hatchTile(paint.color('--color-text-muted')), 'repeat');
    drawFrame(ctx, soft, layout, frame, { color: (l) => paint.color(LEVEL_ROLE(l)) }, hatch);
    const map = mapRef.current?.getMap();
    const src = map?.getSource('heat') as CanvasSource | undefined;
    if (map && src) {
      src.play();
      map.triggerRepaint();
      map.once('render', () => src.pause());
    }
  }, [mapReady, showHeat, heat, layout, canvas, soft, mode, paint]);
  useEffect(() => { drawn.current = ''; }, [canvas]);

  // Drive mode: start following as soon as the control is ready. Its support check is asynchronous and MapLibre
  // enables the control's button when it finishes; triggering before that only logs a warning, so wait for the
  // enabled button (a few frames), then trigger once. Unmounting the control stops the watch.
  const geoRef = useRef<GeolocateControlInstance>(null);
  const quietIcons = useRef<unknown>(null);
  const driving = !!drive;
  useEffect(() => {
    if (!driving || !mapReady) return;
    let tries = 0, frame = 0;
    const ready = () => !!mapRef.current?.getContainer().querySelector('.maplibregl-ctrl-geolocate:not([disabled])');
    const go = () => {
      if (ready() || tries++ >= 120) { geoRef.current?.trigger(); return; }
      frame = requestAnimationFrame(go);
    };
    go();
    return () => cancelAnimationFrame(frame);
  }, [driving, mapReady]);

  const sel = routes.find((r) => r.id === selectedId) ?? null;
  const truck = showHeat && heat && sel ? pointAtMile(sel, mileAt(sel, frameTime(heat.heatmap, heat.hour))) : null;

  // Fit the routes once per plan (not on every selection, so the driver's own pan/zoom is kept).
  const bounds = useMemo(() => boundsOf(routes), [routes]);
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !bounds) return;
    map.fitBounds(bounds, { padding: fitPadding(), duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 600, maxZoom: 9 });
    // the padding is read when the routes change; a resize alone does not refit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bounds]);

  return (
    <div className="route-map" data-part="route-map">
      <Map
        ref={mapRef}
        mapLib={mapLib}
        initialViewState={US_VIEW}
        mapStyle={STYLE[mode]}
        style={{ position: 'absolute', inset: 0 }}
        attributionControl={{ compact: true }}
        interactiveLayerIds={['route-lines-other', 'route-lines-selected']}
        onClick={(e) => { const id = e.features?.[0]?.properties?.routeId; if (typeof id === 'string') onSelect(id); }}
        onStyleData={(e) => {
          // OpenFreeMap's style names a few POI icons (e.g. "circle-11") its sprite lacks; MapLibre draws nothing
          // for them and warns. MapLibre's missing-image resolver registers an empty image under that name, which
          // keeps the same look without the warning. Set on the first style data (icons are asked for before
          // "load"), once per map; the map keeps it across the light/dark style swap.
          const map = e.target;
          if (quietIcons.current === map) return;
          quietIcons.current = map;
          map.setMissingStyleImageResolver(async (id: string) => {
            if (!map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
          });
        }}
        onError={(e) => { if (!isOfflineFetchError(e.error, navigator.onLine)) console.error(e.error); }}
        onLoad={(e) => { setMapReady(true); if (bounds) e.target.fitBounds(bounds, { padding: fitPadding(), duration: 0, maxZoom: 9 }); }}
        cursor="default"
        reuseMaps
      >
        <Source id="routes" type="geojson" data={lines}>
          <Layer id="route-lines-other" type="line" filter={['==', ['get', 'selected'], 0]}
            layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            paint={{ 'line-color': ['get', 'color'], 'line-width': paint.thin, 'line-opacity': 0.75 }} />
          <Layer id="route-halo" type="line" filter={['==', ['get', 'selected'], 1]}
            layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            paint={{ 'line-color': paint.halo, 'line-width': paint.width + 4 }} />
          <Layer id="route-lines-selected" type="line" filter={['==', ['get', 'selected'], 1]}
            layout={{ 'line-join': 'round', 'line-cap': 'round' }}
            paint={{ 'line-color': ['get', 'color'], 'line-width': paint.width }} />
        </Source>
        {truck && heat ? (
          <Marker longitude={truck[0]} latitude={truck[1]} anchor="center" style={{ zIndex: 3 }}>
            <span className="map-truck" role="img" aria-label={`Your truck at ${hourLabel(heat.heatmap, heat.hour)}`} data-part="truck">
              <Icon name="car" />
            </span>
          </Marker>
        ) : null}
        {drive ? (
          <GeolocateControl ref={geoRef} position="bottom-right" trackUserLocation showUserLocation={false} showAccuracyCircle={false}
            positionOptions={{ enableHighAccuracy: true }} fitBoundsOptions={{ maxZoom: 9 }}
            onGeolocate={(e) => drive.onPosition(e.coords.longitude, e.coords.latitude)}
            onError={(e) => drive.onLocationError(e.code)} />
        ) : null}
        {drive?.you ? (
          <Marker longitude={drive.you[0]} latitude={drive.you[1]} anchor="center" style={{ zIndex: 4 }}>
            <span className="map-you" role="img" aria-label="You are here" data-part="you" />
          </Marker>
        ) : null}
        {(drive ? [] : routes).map((r, i) => {
          const [lon, lat] = bubblePoint(r, i);
          const traffic = trafficOf(r);
          const pressed = r.id === selectedId;
          return (
            <Marker key={r.id} longitude={lon} latitude={lat} anchor="bottom" style={{ zIndex: pressed ? 2 : 1 }}>
              <button type="button" className="bub" aria-pressed={pressed} data-part="bubble"
                aria-label={`${r.name}: ${formatDuration(r.trip_s)}${tags[r.id] ? `, ${tags[r.id]}` : ''}, ${TRAFFIC_WORD[traffic]}`}
                onClick={(e) => { e.stopPropagation(); onSelect(r.id); }}>
                <span className="bub-top"><b>{formatDuration(r.trip_s, true)}</b>{tags[r.id] ? <span className="bub-tag">{tags[r.id]}</span> : null}</span>
                <small data-traffic={traffic}><Icon name="car" />{TRAFFIC_WORD[traffic]}</small>
              </button>
            </Marker>
          );
        })}
      </Map>

      <div className="map-tools">
        <button type="button" className="mapbtn" aria-label="Map layers" aria-expanded={layersOpen} data-part="layers-button"
          onClick={() => setLayersOpen((o) => !o)}>
          <Icon name="layers" />
        </button>
        {layersOpen ? (
          <div className="ui-card map-layers" role="region" aria-label="Map layers" data-part="layers">
            <b>Map layers</b>
            <Switch label="Weather over time (0–48 h)" checked={heatOn} onChange={(on) => onHeatOn?.(on)} part="heat-view" />
            <Switch label="Colour lines by traffic" checked={byTraffic} onChange={setByTraffic} part="traffic-view" />
            {byTraffic ? (
              <div className="map-legend" aria-label="Traffic colours">
                {(['free', 'slow', 'heavy'] as Traffic[]).map((t) => (
                  <span key={t}><i style={{ background: `var(${TRAFFIC_ROLE[t]})` }} />{TRAFFIC_WORD[t]}</span>
                ))}
              </div>
            ) : (
              <div className="map-legend" aria-label="Weather risk colours">
                {LEVELS.map((l) => <span key={l}><i style={{ background: `var(${LEVEL_ROLE(l)})` }} />{LEVEL_WORD[l]}</span>)}
                {heatOn ? <span><i className="map-legend-hatch" />{LEVEL_WORD.no_forecast}</span> : null}
              </div>
            )}
            {!routes.length ? <p className="ui-hint">Plan a trip to see its routes and weather over time here.</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
