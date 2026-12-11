// The plan reply from POST /api/trips (backend/routing/services/trip_planner.py). Nothing is saved server-side: this
// reply is the whole result, and the page keeps it in memory.
import type { TripRequest } from './request';
import type { Route } from './route';

export type RankReason =
  | 'fewer_no_travel_miles' | 'fewer_severe_miles' | 'fewer_high_miles' | 'lower_average_risk' | 'shorter_travel_time'
  | 'tie' | 'only_route';

export interface Advice {
  /** Hours later than the planned departure. */
  offset_h: number;
  /** The worst level at that start. */
  level: string;
  /** High-or-worse miles that start avoids. */
  miles_avoided: number;
}

export interface PlanReply {
  inputs: TripRequest;
  routes: Route[];
  recommended_id: string | null;
  reason: RankReason | string;
  all_no_travel: boolean;
  advisor: Advice | null;
  checkpoint_hours: { start: string; hours: number; cells: Array<[number, number]>; data: string[] };
  heatmap: { cell_deg: number; cells: Array<[number, number]>; start: string; hours: number; frames: string[] };
  notes: Array<{ code: string; message: string }>;
  planned_at: string;
  /** Oldest weather reading used (note r5-f7). */
  forecast_at: string;
}

/** Why the recommended route won, in plain words. */
export const REASON_WORDS: Record<string, string> = {
  fewer_no_travel_miles: 'fewest No Travel miles',
  fewer_severe_miles: 'fewest Severe miles',
  fewer_high_miles: 'fewest High-risk miles',
  lower_average_risk: 'lowest weather risk overall',
  shorter_travel_time: 'same weather risk, shorter drive',
  tie: 'routes are equal on weather and time',
  only_route: 'the only truck route found',
};
