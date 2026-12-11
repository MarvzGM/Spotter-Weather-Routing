// Public face of the trip entity (the api segment is imported directly by model code, never through here, so a
// piece that imports this index can never reach a server call).
import './ui/trip.css';
export { REASON_WORDS, type Advice, type PlanReply, type RankReason } from './model/reply';
export {
  DEFAULT_INTERVAL, INTERVALS, LOAD_MAX_LB, LOAD_MIN_LB, WORDS, checkParts, checkRequest, decodeQuery, encodeQuery,
  isInterval, isPlace, parseLoad, readTripQuery, startNowIfPassed,
  type FieldErrors, type Interval, type Place, type TripField, type TripRequest,
} from './model/request';
export {
  ALERT_AHEAD_MI, CAUSE_WORDS, DRIVE_WORDS, FORECAST_MAX_AGE_H, decodeHours, driveStatus, plannedTimeAt, snapToRoute,
  type CheckpointHours, type DriveAlert, type DriveStatus,
} from './model/drive';
export {
  LAST_HOUR, NO_FORECAST_BYTE, byteLevel, decodeFrames, frameTime, hourLabel, type Heatmap,
} from './model/heatmap';
export {
  LEVELS, LEVEL_WORD, TRAFFIC_WORD, boundsOf, bubblePoint, fastest, formatDuration, levelColor, levelRuns, loadFact,
  localDayTime, localTime, mileAt, pointAtMile, problemsText, routeLegs, routeTags, timeVersus, trafficOf, weatherSentence,
  type Checkpoint, type Leg, type Level, type Route, type RouteSummary, type Traffic,
} from './model/route';
export { CheckpointList } from './ui/CheckpointList';
export { RiskStrip } from './ui/RiskStrip';
export { RouteCard, type RouteCardProps } from './ui/RouteCard';
