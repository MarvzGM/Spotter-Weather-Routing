// GET /api/incidents?ids= — details for one route's road problems (at most 20 ids; the server checks their form
// and calls only TomTom's fixed host).
import { api, type Result } from '../../../shared/api';

export interface IncidentDetail {
  id: string;
  available: boolean;
  road?: string | null;
  description: string;
  where?: string | null;
  delay_s?: number | null;
}

export const MAX_INCIDENT_IDS = 20;

export function incidentDetails(ids: string[]): Promise<Result<IncidentDetail[]>> {
  return api().get<IncidentDetail[]>('/incidents', { ids: ids.slice(0, MAX_INCIDENT_IDS).join(',') });
}
