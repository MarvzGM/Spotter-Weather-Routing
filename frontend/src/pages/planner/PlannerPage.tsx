// The planner page (plans T6–T7; approved boards IndexDesktop / IndexPhone, Option C "Answer first, calm").
// The map fills the screen; on a computer a 400 px column floats on the left, on a phone a bottom sheet holds the
// same cards. Views: the form, the answer (summary + answer card), or Compare. Note r5-f6: after a plan the page writes
// the trip's inputs into its URL so a reload re-plans it; a passed departure moves to now first (note r5-f1).
import { Suspense, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDayTime, setColorMode, useColorMode } from '../../shared/lib';
import { Icon } from '../../shared/ui';
import { checkRequest, decodeQuery, encodeQuery, startNowIfPassed, type PlanReply, type TripRequest } from '../../entities/trip';
import { AnswerCard, TripSummary } from '../../widgets/answer-card';
import { RouteCompare } from '../../widgets/route-compare';
import { RouteMap } from '../../widgets/route-map';
import { RulesDialog } from '../../widgets/risk-rules';
import { TripForm } from '../../widgets/trip-form';
import './planner.css';

type View = 'form' | 'answer' | 'compare';
const WIDE = '(min-width: 48rem)';

function readStart(search: string, now: Date): { request: TripRequest | null; movedFrom: Date | null } {
  const asked = decodeQuery(search);
  if (!asked) return { request: null, movedFrom: null };
  const { request, movedFrom } = startNowIfPassed(asked, now);
  return Object.keys(checkRequest(request, now)).length ? { request: null, movedFrom: null } : { request, movedFrom };
}

function useWide(): boolean {
  return useSyncExternalStore(
    (fn) => { const m = matchMedia(WIDE); m.addEventListener('change', fn); return () => m.removeEventListener('change', fn); },
    () => matchMedia(WIDE).matches,
    () => true,
  );
}

export default function PlannerPage() {
  const [params, setParams] = useSearchParams();
  const start = useMemo(() => readStart(params.toString(), new Date()), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [request, setRequest] = useState<TripRequest | null>(start.request);
  const [autoPlan, setAutoPlan] = useState(!!start.request);
  const [formKey, setFormKey] = useState(0);
  const [reply, setReply] = useState<PlanReply | null>(null);
  const [view, setView] = useState<View>('form');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const mode = useColorMode();
  const wide = useWide();

  function planned(next: PlanReply, req: TripRequest) {
    setReply(next);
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
  const headRef = useRef<HTMLElement>(null);
  const fitPadding = () => {
    const panel = panelRef.current?.getBoundingClientRect();
    const head = headRef.current?.getBoundingClientRect();
    const gap = 24;
    const bubble = 64; // a route bubble stands above its point
    return wide
      ? { top: gap + bubble, right: gap * 3, bottom: gap, left: (panel?.right ?? 0) + gap }
      : { top: (head?.bottom ?? 0) + gap + bubble, right: gap, bottom: (panel?.height ?? 0) + gap, left: gap };
  };

  const selected = selectedId ?? reply?.recommended_id ?? null;

  return (
    <main className="planner" data-part="planner-page" data-view={view}>
      <Suspense fallback={<div className="route-map" aria-hidden />}>
        <RouteMap routes={reply?.routes ?? []} recommendedId={reply?.recommended_id ?? null} selectedId={selected}
          onSelect={(id) => { setSelectedId(id); if (view === 'form' && reply) setView('answer'); }} mode={mode} fitPadding={fitPadding} />
      </Suspense>

      <header ref={headRef} className="ui-card planner-head" data-part="app-header">
        <span className="planner-brand"><Icon name="pin" /><b>Spotter</b><span>Routes</span></span>
        <button type="button" className="planner-link" onClick={() => setRulesOpen(true)} data-part="rules-link">How risk is scored</button>
        <button type="button" className="mapbtn" aria-label={mode === 'dark' ? 'Use light mode' : 'Use dark mode'}
          onClick={() => setColorMode(mode === 'dark' ? 'light' : 'dark')} data-part="theme-button">
          <Icon name={mode === 'dark' ? 'sun' : 'moon'} />
        </button>
      </header>

      <div ref={panelRef} className="planner-panel" role="region" aria-label="Trip panel">
        {start.movedFrom && view === 'form' ? (
          <p className="ui-card ui-hint planner-note" data-part="moved-note">
            This trip was set to leave {formatDayTime(start.movedFrom)}; showing it leaving now with current weather.
          </p>
        ) : null}
        {view === 'form' || !reply || !request ? (
          <TripForm key={formKey} initial={request} autoPlan={autoPlan} onPlanned={planned} />
        ) : (
          <>
            <TripSummary request={request} onEdit={() => { setAutoPlan(false); setFormKey((k) => k + 1); setView('form'); }} />
            {view === 'answer' && selected ? (
              <AnswerCard reply={reply} routeId={selected} onCompare={() => setView('compare')}
                onUseLater={(departure) => replanFrom({ ...request, departure })} />
            ) : null}
            {view === 'compare' && selected ? (
              <RouteCompare reply={reply} selectedId={selected} onSelect={setSelectedId} onBack={() => setView('answer')} />
            ) : null}
          </>
        )}
      </div>

      <RulesDialog open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </main>
  );
}
