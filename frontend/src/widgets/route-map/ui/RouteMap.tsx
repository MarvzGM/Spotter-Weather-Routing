// The map (plan T7; parts 1, 6, 7 of the approved boards). MapLibre GL on OpenFreeMap vector tiles through
// react-map-gl. Route lines are drawn by the GPU from one GeoJSON source: each route cut into legs by checkpoint
// level, the selected one thick over a halo, the others thin. Colours are read from tokens.css (MA5), so light/dark
// and every hue stay in one place. Bubbles (time, tag, traffic) select a route; so does tapping its line.
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useMemo, useRef, useState } from 'react';
import Map, { Layer, Marker, Source, type MapRef } from 'react-map-gl/maplibre';
import { Icon, Switch } from '../../../shared/ui';
import {
  LEVELS, LEVEL_WORD, TRAFFIC_WORD, boundsOf, bubblePoint, formatDuration, routeLegs, routeTags, trafficOf,
  type Level, type Route, type Traffic,
} from '../../../entities/trip';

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
}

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

export default function RouteMap({ routes, recommendedId, selectedId, onSelect, mode, fitPadding }: RouteMapProps) {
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
        onLoad={(e) => { if (bounds) e.target.fitBounds(bounds, { padding: fitPadding(), duration: 0, maxZoom: 9 }); }}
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
        {routes.map((r, i) => {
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
              </div>
            )}
            {!routes.length ? <p className="ui-hint">Plan a trip to see its routes here.</p> : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
