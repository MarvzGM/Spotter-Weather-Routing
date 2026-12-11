// A value that many events may push but the screen takes at most once per animation frame, and only when it changed
// (learnings-smooth-scroll §3: input handlers only record; one requestAnimationFrame does the write).
import { useCallback, useEffect, useRef, useState } from 'react';

export function useFrameValue<T>(initial: T, same: (a: T, b: T) => boolean = Object.is): [T, (next: T) => void] {
  const [value, setValue] = useState(initial);
  const latest = useRef(initial);
  const shown = useRef(initial);
  const frame = useRef(0);
  const sameRef = useRef(same);
  sameRef.current = same;

  const push = useCallback((next: T) => {
    latest.current = next;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      if (!sameRef.current(shown.current, latest.current)) {
        shown.current = latest.current;
        setValue(latest.current);
      }
    });
  }, []);

  useEffect(() => () => { if (frame.current) cancelAnimationFrame(frame.current); }, []);
  return [value, push];
}
