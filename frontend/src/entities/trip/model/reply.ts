// The plan reply from POST /api/trips. T6 needs only its outline; T7 types the routes and checkpoints it draws.
import type { TripRequest } from './request';

export interface PlanReply {
  inputs: TripRequest;
  routes: unknown[];
  [key: string]: unknown;
}
