// The answer card (parts 2, 3, 8 of the approved boards): the recommended route in one line, its risk strip and
// weather sentence, three facts (load, time versus the fastest, tolls), the leave-later tip when there is one, and the
// actions Start / Compare routes / Share. When every route has a No Travel stretch, a stop banner comes first.
import { formatWhole, shiftIso } from '../../../shared/lib';
import { AlertLine, Button, FactChips, Icon, type Fact } from '../../../shared/ui';
import {
  REASON_WORDS, RiskStrip, loadFact, localDayTime, timeVersus, weatherSentence, type PlanReply,
} from '../../../entities/trip';
import { ShareButton } from '../../../features/share-trip';

export interface AnswerCardProps {
  reply: PlanReply;
  /** The route shown (the recommended one unless the driver picked another). */
  routeId: string;
  onCompare: () => void;
  onStart?: (() => void) | undefined;
  /** Re-plan with a later departure (ISO with offset). */
  onUseLater: (departure: string) => void;
}

export function AnswerCard({ reply, routeId, onCompare, onStart, onUseLater }: AnswerCardProps) {
  const route = reply.routes.find((r) => r.id === routeId) ?? reply.routes[0];
  if (!route) return null;
  const recommended = route.id === reply.recommended_id;
  const load = loadFact(route, reply.inputs.load_lb);
  const facts: Fact[] = [{ text: load.text, tone: load.tone, icon: load.tone === 'good' ? 'check' : 'warn' }, { text: timeVersus(route, reply.routes) }];
  if (route.summary.has_tolls) facts.push({ text: 'Has tolls' });
  const advice = reply.advisor;
  const later = advice ? shiftIso(reply.inputs.departure, advice.offset_h) : null;
  const best = reply.routes.find((r) => r.id === reply.recommended_id);

  return (
    <section className="answer ui-card" aria-label="Answer" data-part="answer-card">
      {reply.all_no_travel && best ? (
        <div className="answer-stop" role="alert" data-part="all-no-travel">
          <AlertLine tone="bad" words={`Every route has a No Travel stretch for ${formatWhole(reply.inputs.load_lb)} lb. ${best.name} is the least risky. Consider a later departure.`} />
        </div>
      ) : null}
      <span className="answer-eyebrow">
        <Icon name="shield" />{recommended ? 'Recommended' : 'Your pick'}
        {recommended && REASON_WORDS[reply.reason] ? <span className="answer-why"> · {REASON_WORDS[reply.reason]}</span> : null}
      </span>
      <h2 className="answer-title">{recommended ? 'Take ' : ''}{route.name}{route.summary.via ? `, via ${route.summary.via}` : ''}</h2>
      <RiskStrip route={route} />
      <p className="answer-line">{weatherSentence(route)}</p>
      <FactChips facts={facts} />
      {advice && later ? (
        <div className="answer-tip" data-part="leave-later">
          <span>
            Leave {advice.offset_h} h later ({localDayTime(later)}): avoids {formatWhole(advice.miles_avoided)} High-or-worse miles.
          </span>
          <Button size="small" onClick={() => onUseLater(later)} part="use-later">Use {localDayTime(later)}</Button>
        </div>
      ) : null}
      <div className="answer-actions" data-part="actions">
        {onStart ? <Button kind="main" icon="start" onClick={onStart} part="start">Start</Button> : null}
        <Button onClick={onCompare} part="compare">Compare routes</Button>
        <ShareButton request={reply.inputs} />
      </div>
    </section>
  );
}
