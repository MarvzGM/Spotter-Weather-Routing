// "Weather over time" (part 7): play/pause, a 0–48 h range and its label ("Fri 16:00 (+8 h)"). Speed rules (plan T8,
// learnings-smooth-scroll §2H/§3): ONE requestAnimationFrame loop does every write; the input handler only records the
// value it was given, so a fast drag costs one redraw per frame, and a value is written only when it changed.
import { useEffect, useRef, useState } from 'react';
import { Icon } from '../../../shared/ui';
import { LAST_HOUR, hourLabel, type Heatmap } from '../../../entities/trip';

/** How long one hour stays on screen while playing. */
export const PLAY_STEP_MS = 700;

export interface TimeSliderProps {
  heatmap: Pick<Heatmap, 'start'>;
  hour: number;
  onHour: (hour: number) => void;
}

export function TimeSlider({ heatmap, hour, onHour }: TimeSliderProps) {
  const [playing, setPlaying] = useState(false);
  const pending = useRef<number | null>(null);
  const shown = useRef(hour);
  const last = useRef(0);
  const frame = useRef(0);
  const playingRef = useRef(false);
  shown.current = hour;

  function tick(now: number) {
    frame.current = 0;
    let next = shown.current;
    if (pending.current !== null) { next = pending.current; pending.current = null; }
    if (playingRef.current && now - last.current >= PLAY_STEP_MS) {
      last.current = now;
      next = Math.min(LAST_HOUR, next + 1);
      if (next >= LAST_HOUR) { playingRef.current = false; setPlaying(false); }
    }
    if (next !== shown.current) { shown.current = next; onHour(next); }
    if (playingRef.current) frame.current = requestAnimationFrame(tick);
  }
  function kick() { if (!frame.current) frame.current = requestAnimationFrame(tick); }

  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);

  // The range is uncontrolled (React would otherwise snap the thumb back until the next frame applies the value);
  // the hour is written to it only when it changed elsewhere (playing, a new plan).
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const el = input.current;
    if (el && el.value !== String(hour)) el.value = String(hour);
  }, [hour]);

  function togglePlay() {
    const on = !playingRef.current;
    playingRef.current = on;
    setPlaying(on);
    if (on) {
      if (shown.current >= LAST_HOUR) pending.current = 0;
      last.current = performance.now();
      kick();
    }
  }

  const label = hourLabel(heatmap, hour);
  return (
    <div className="ui-card time-slider" role="group" aria-label="Weather over time" data-part="time-slider">
      <button type="button" className="mapbtn" aria-label={playing ? 'Pause' : 'Play weather over time'} onClick={togglePlay} data-part="play">
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <input ref={input} type="range" min={0} max={LAST_HOUR} step={1} defaultValue={hour} aria-label="Hours after departure" aria-valuetext={label}
        onChange={(e) => { pending.current = Number(e.currentTarget.value); kick(); }} data-part="hour" />
      <b data-part="hour-label">{label}</b>
    </div>
  );
}
