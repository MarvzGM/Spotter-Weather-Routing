// GET /api/rules — the risk thresholds and load rules, read from the server's risk.py (one source for the dialog).
import { api, type Result } from '../../../shared/api';

export interface Band { from?: number; above?: number; level: string }
export interface LoadRule { gust_from: number; gust_below: number; over_lb: number; level: string }
export interface RiskRules { wind_mph: Band[]; rain_in_hr: Band[]; snow_in_hr: Band[]; load: LoadRule[] }

export function riskRules(): Promise<Result<RiskRules>> {
  return api().get<RiskRules>('/rules');
}
