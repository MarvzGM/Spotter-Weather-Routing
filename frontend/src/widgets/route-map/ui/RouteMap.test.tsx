// RouteMap's drive start (T8b, T9 console sweep): it triggers MapLibre's GeolocateControl only once the control's
// support check has finished (MapLibre enables the control's button then), and exactly once — triggering earlier
// only logged "Geolocate control triggered before added to a map". react-map-gl is replaced by a thin stand-in:
// the test owns the map container and the control's trigger, and runs animation frames by hand.
import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({ trigger: vi.fn(() => true), container: null as HTMLDivElement | null }));

vi.mock('maplibre-gl/dist/maplibre-gl.css', () => ({}));
vi.mock('maplibre-gl/dist/maplibre-gl-worker.mjs?url', () => ({ default: 'worker.js' }));
vi.mock('maplibre-gl', () => ({ setWorkerUrl: () => undefined }));
vi.mock('react-map-gl/maplibre', async () => {
  const React = await import('react');
  type Props = { children?: React.ReactNode; onLoad?: (e: unknown) => void };
  const Map = React.forwardRef<unknown, Props>(function Map(props, ref) {
    fake.container ??= document.createElement('div');
    React.useImperativeHandle(ref, () => ({ getContainer: () => fake.container, fitBounds: () => undefined, getMap: () => null }));
    React.useEffect(() => { props.onLoad?.({ target: { fitBounds: () => undefined } }); }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return React.createElement('div', null, props.children);
  });
  const GeolocateControl = React.forwardRef<unknown, object>(function GeolocateControl(_props, ref) {
    React.useImperativeHandle(ref, () => ({ trigger: fake.trigger }));
    return null;
  });
  const Pass = (p: { children?: React.ReactNode }) => React.createElement(React.Fragment, null, p.children);
  return { default: Map, GeolocateControl, Layer: () => null, Marker: Pass, Source: Pass };
});

import RouteMap from './RouteMap';

let frames: FrameRequestCallback[] = [];
const runFrames = (n: number) => {
  for (let i = 0; i < n; i++) {
    const due = frames;
    frames = [];
    act(() => { due.forEach((f) => f(performance.now())); });
  }
};

beforeEach(() => {
  frames = [];
  fake.trigger.mockClear();
  fake.container = document.createElement('div');
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => { frames.push(cb); return frames.length; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

const driving = {
  routes: [], recommendedId: null, selectedId: null, onSelect: () => undefined, mode: 'light' as const,
  fitPadding: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  drive: { you: null, onPosition: () => undefined, onLocationError: () => undefined },
};

describe('RouteMap drive start', () => {
  it('waits for MapLibre to enable the location button, then triggers once', () => {
    const button = document.createElement('button');
    button.className = 'maplibregl-ctrl-geolocate';
    button.disabled = true;
    fake.container!.appendChild(button);
    render(<RouteMap {...driving} />);
    runFrames(10);
    expect(fake.trigger).not.toHaveBeenCalled();
    button.disabled = false;
    runFrames(2);
    expect(fake.trigger).toHaveBeenCalledTimes(1);
    runFrames(10);
    expect(fake.trigger).toHaveBeenCalledTimes(1);
  });

  it('still triggers once if the button never turns up (about two seconds of frames)', () => {
    render(<RouteMap {...driving} />);
    runFrames(119);
    expect(fake.trigger).not.toHaveBeenCalled();
    runFrames(3);
    expect(fake.trigger).toHaveBeenCalledTimes(1);
  });
});
