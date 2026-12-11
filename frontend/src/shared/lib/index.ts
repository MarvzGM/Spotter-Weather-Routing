export { pickMode, setColorMode, useColorMode, type ColorMode } from './colorMode';
export { distanceMiles, isLatLon, type LatLon, type NamedPoint } from './geo';
export { dateValue, formatDayTime, fromLocalFields, nextWholeHour, shiftIso, timeValue, toOffsetIso, zoneShortName } from './time';
export { useDebounced } from './useDebounced';
export { useFrameValue } from './useFrameValue';

/** "38,000" — whole numbers with thousands separators, the same everywhere. */
export function formatWhole(n: number, locale = 'en-US'): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(n);
}
