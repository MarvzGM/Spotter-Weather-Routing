// The map is its own lazy chunk (MapLibre is over 1 MB): the planner's form shows before it loads.
import { lazy } from 'react';
import './ui/map.css';

export const RouteMap = lazy(() => import('./ui/RouteMap'));
export type { ColorMode, RouteMapProps } from './ui/RouteMap';
export { TimeSlider, type TimeSliderProps } from './ui/TimeSlider';
