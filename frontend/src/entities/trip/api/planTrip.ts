// POST /api/trips — plan a trip (nothing is saved; the reply is the whole result). A POST is never resent.
import { api, type Result } from '../../../shared/api';
import type { PlanReply } from '../model/reply';
import type { TripRequest } from '../model/request';

export function planTrip(request: TripRequest): Promise<Result<PlanReply>> {
  return api().post<PlanReply>('/trips', request);
}
