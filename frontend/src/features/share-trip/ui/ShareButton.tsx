// Share (part 8): copies the trip link and says "Link copied"; if the browser blocks the clipboard it says so and
// puts the link in the address bar, where it can be copied by hand.
import { useState } from 'react';
import { Button, Toast } from '../../../shared/ui';
import type { TripRequest } from '../../../entities/trip';
import { copyText, shareUrl } from '../model/shareLink';

export function ShareButton({ request }: { request: TripRequest }) {
  const [toast, setToast] = useState<string | null>(null);
  async function share() {
    const url = shareUrl(request, window.location.origin);
    if (await copyText(url)) setToast('Link copied');
    else {
      window.history.replaceState(null, '', url);
      setToast('Copy blocked — the link is now in the address bar');
    }
  }
  return (
    <>
      <Button icon="share" onClick={() => { void share(); }} part="share">Share</Button>
      <Toast words={toast} onClose={() => setToast(null)} />
    </>
  );
}
