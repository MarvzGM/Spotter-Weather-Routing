// The planner page (plans T6–T8; approved boards IndexDesktop / IndexPhone, Option C "Answer first, calm").
// T8: "Weather over time" in Layers shows the heat layer and the 0–48 h slider (bottom of the map on a computer, just
// above the sheet on a phone); /trip (SharedTripPage) renders this page for a valid share link.
// The map fills the screen; on a computer a 400 px column floats on the left, on a phone a bottom sheet holds the
// same cards. Views: the form, the answer (summary + answer card), or Compare. Note r5-f6: after a plan the page writes
// the trip's inputs into its URL so a reload re-plans it; a passed departure moves to now first (note r5-f1).
import { Suspense, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDayTime, setColorMode, toOffsetIso, useColorMode, useFrameValue } from '../../shared/lib';
import { AlertLine, Icon } from '../../shared/ui';
import {
  decodeFrames, decodeHours, driveStatus, encodeQuery, readTripQuery, snapToRoute, type PlanReply, type TripRequest,
} from '../../entities/trip';
import { AnswerCard, TripSummary } from '../../widgets/answer-card';
import { DriveCard } from '../../widgets/drive-panel';
import { RouteCompare } from '../../widgets/route-compare';
import { RouteMap, TimeSlider } from '../../widgets/route-map';
import { RulesDialog } from '../../widgets/risk-rules';
import { TripForm } from '../../widgets/trip-form';
import './planner.css';

type View = 'form' | 'answer' | 'compare' | 'drive';
const WIDE = '(min-width: 48rem)';
const LOCATION_OFF = "Location is off, so drive mode can't follow you. Your routes are still here.";
type Fix = { lon: number; lat: number } | null;
const sameFix = (a: Fix, b: Fix) => a === b || (!!a && !!b && a.lon === b.lon && a.lat === b.lat);

function useWide(): boolean {
  return useSyncExternalStore(
    (fn) => { const m = matchMedia(WIDE); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); },
    () => matchMedia(WIDE).matches,
    () => true,
  );
}

export default function PlannerPage() {
  const [params, setParams] = useSearchParams();
  const start = useMemo(() => readTripQuery(params.toString(), new Date()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [request, setRequest] = useState<TripRequest | null>(start.request);
  const [autoPlan, setAutoPlan] = useState(!!start.request);
  const [formKey, setFormKey] = useState(0);
  const [reply, setReply] = useState<PlanReply | null>(null);
  const [view, setView] = useState<View>('form');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [heatOn, setHeatOn] = useState(false);
  const [hour, setHour] = useState(0);
  const mode = useColorMode();
  const wide = useWide();
  // Frames are decoded once per plan; the slider only picks one (no request, no decode per move).
  const frames = useMemo(() => (reply ? decodeFrames(reply.heatmap) : null), [reply]);
  const heat = useMemo(() => (reply && frames ? { heatmap: reply.heatmap, frames, hour } : null), [reply, frames, hour]);
  // Drive mode (T8b): positions arrive at GPS rate; the page takes the latest once per frame, and only when it moved.
  const [fix, pushFix] = useFrameValue<Fix>(null, sameFix);
  const [locationOff, setLocationOff] = useState(false);
  const hourCells = useMemo(() => (reply ? decodeHours(reply.checkpoint_hours) : null), [reply]);

  function planned(next: PlanReply, req: TripRequest) {
    setReply(next);
    setHour(0);
    setRequest(req);
    setSelectedId(next.recommended_id ?? next.routes[0]?.id ?? null);
    setView('answer');
    const m = params.get('mode');
    setParams(`${encodeQuery(req)}${m ? `&mode=${encodeURIComponent(m)}` : ''}`, { replace: true });
  }

  function replanFrom(next: TripRequest) {
    setRequest(next);
    setAutoPlan(true);
    setFormKey((k) => k + 1);
    setView('form');
  }

  const panelRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const headRef = useRef<HTMLElement>(null);
  const fitPadding = () => {
    const panel = panelRef.current?.getBoundingClientRect();
    const dock = dockRef.current?.getBoundingClientRect();
    const head = headRef.current?.getBoundingClientRect();
    const gap = 24;
    const bubble = 64; // a route bubble stands above its point
    return wide
      ? { top: gap + bubble, right: gap * 3, bottom: gap, left: (panel?.right ?? 0) + gap }
      : { top: (head?.bottom ?? 0) + gap + bubble, right: gap, bottom: (dock?.height ?? 0) + gap, left: gap };
  };

  const selected = selectedId ?? reply?.recommended_id ?? null;
  const driveRoute = view === 'drive' ? reply?.routes.find((r) => r.id === selected) ?? null : null;
  const snapped = driveRoute && fix ? snapToRoute(driveRoute, fix.lon, fix.lat) : null;
  const drive = driveRoute && reply && hourCells && snapped
    ? driveStatus(driveRoute, reply.checkpoint_hours, hourCells, snapped.mile, new Date(), reply.forecast_at)
    : null;

  function startDrive() {
    pushFix(null);
    setLocationOff(false);
    setHeatOn(false);
    setView('drive');
  }
  // Note r5-f3: mid-drive, Plan again starts from where the driver is; before a position is known, from the trip's start.
  function planAgainNow() {
    if (!request) return;
    const origin = snapped ? { label: 'Your position', lat: +snapped.point[1].toFixed(5), lon: +snapped.point[0].toFixed(5) } : request.origin;
    replanFrom({ ...request, origin, departure: toOffsetIso(new Date()) });
  }
  const slider = heatOn && reply && view !== 'form'
    ? <TimeSlider heatmap={reply.heatmap} hour={hour} onHour={setHour} />
    : null;

  return (
    <main className="planner" data-part="planner-page" data-view={view}>
      <Suspense fallback={<div className="route-map" aria-hidden />}>
        <RouteMap routes={reply?.routes ?? []} recommendedId={reply?.recommended_id ?? null} selectedId={selected}
          onSelect={(id) => { setSelectedId(id); if (view === 'form' && reply) setView('answer'); }} mode={mode} fitPadding={fitPadding}
          heat={heat} heatOn={heatOn} onHeatOn={setHeatOn}
          drive={driveRoute ? {
            you: snapped?.point ?? null,
            onPosition: (lon, lat) => pushFix({ lon, lat }),
            onLocationError: (code) => { if (code === 1) { setLocationOff(true); setView('answer'); } },
          } : null} />
      </Suspense>

      <header ref={headRef} className="ui-card planner-head" data-part="app-header">
        <span className="planner-brand"><Icon name="pin" /><b>Spotter</b><span>Routes</span></span>
        <button type="button" className="planner-link" onClick={() => setRulesOpen(true)} data-part="rules-link">How risk is scored</button>
        <button type="button" className="mapbtn" aria-label={mode === 'dark' ? 'Use light mode' : 'Use dark mode'}
          onClick={() => setColorMode(mode === 'dark' ? 'light' : 'dark')} data-part="theme-button">
          <Icon name={mode === 'dark' ? 'sun' : 'moon'} />
        </button>
      </header>

      {wide && slider ? <div className="planner-slider">{slider}</div> : null}

      <div ref={dockRef} className="planner-dock">
        {!wide && slider ? <div className="planner-slider">{slider}</div> : null}
        <div ref={panelRef} className="planner-panel" role="region" aria-label="Trip panel">
          {start.movedFrom && view !== 'drive' && request?.departure === start.request?.departure ? (
            <p className="ui-card ui-hint planner-note" data-part="moved-note">
              This trip was set to leave {formatDayTime(start.movedFrom)}; showing it leaving now with current weather.
            </p>
          ) : null}
          {view === 'form' || !reply || !request ? (
            <TripForm key={formKey} initial={request} autoPlan={autoPlan} onPlanned={planned} />
          ) : (
            <>
              {locationOff && view === 'answer' ? (
                <div className="ui-card planner-note" data-part="location-off"><AlertLine tone="info" words={LOCATION_OFF} /></div>
              ) : null}
              {view !== 'drive' ? (
                <TripSummary request={request} onEdit={() => { setAutoPlan(false); setFormKey((k) => k + 1); setView('form'); }} />
              ) : null}
              {view === 'answer' && selected ? (
                <AnswerCard reply={reply} routeId={selected} onCompare={() => setView('compare')} onStart={startDrive}
                  onUseLater={(departure) => replanFrom({ ...request, departure })} />
              ) : null}
              {driveRoute ? (
                <DriveCard route={driveRoute} status={drive} onEnd={() => setView('answer')} onPlanAgain={planAgainNow} />
              ) : null}
              {view === 'compare' && selected ? (
                <RouteCompare reply={reply} selectedId={selected} onSelect={setSelectedId} onBack={() => setView('answer')} />
              ) : null}
            </>
          )}
        </div>
      </div>

      <RulesDialog open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </main>
  );
}
