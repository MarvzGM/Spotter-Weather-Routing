// The share link: /trip?<the trip's inputs> (about 200 characters). It holds inputs, never a result — opening it
// re-plans with the forecast of that moment (no database, owner 2026-12-11).
import { encodeQuery, type TripRequest } from '../../../entities/trip';

export function shareUrl(request: TripRequest, origin: string): string {
  return `${origin}/trip?${encodeQuery(request)}`;
}

/** Copy to the clipboard; false when the browser refuses (no permission, insecure page). */
export async function copyText(text: string, clipboard: Pick<Clipboard, 'writeText'> | undefined = navigator.clipboard): Promise<boolean> {
  if (!clipboard) return false;
  try {
    await clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
