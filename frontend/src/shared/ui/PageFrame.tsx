// PageFrame (plan T6a): the one wrapper every page's states go through — loading (a quiet skeleton), failed (plain
// words + Retry), not found (words + a way back), ready (the page). A page never draws these states itself.
import type { ReactNode } from 'react';
import { Button } from './Button';
import { Icon } from './icons';

export type FrameState = 'loading' | 'failed' | 'notfound' | 'ready';

export interface PageFrameProps {
  state: FrameState;
  children?: ReactNode;
  /** Plain words for a failure (normally readError's output). */
  failedWords?: string;
  onRetry?: () => void;
  notFoundTitle?: string;
  notFoundWords?: string;
  /** Where "not found" leads back to. */
  homeHref?: string;
  homeWords?: string;
}

export function PageFrame({
  state, children, failedWords = 'Something went wrong — try again.', onRetry,
  notFoundTitle = 'Page not found', notFoundWords = 'This address does not lead anywhere.',
  homeHref = '/', homeWords = 'Go to the start',
}: PageFrameProps) {
  if (state === 'ready') return <>{children}</>;
  if (state === 'loading') {
    return (
      <div className="ui-frame-state" data-part="page-loading" aria-busy="true">
        <span className="ui-sr" role="status">Loading…</span>
        <div className="ui-skeleton" aria-hidden><span className="ui-skeleton-bar" /><span className="ui-skeleton-bar" /><span className="ui-skeleton-bar" /></div>
      </div>
    );
  }
  if (state === 'failed') {
    return (
      <div className="ui-frame-state" data-part="page-failed" role="alert">
        <Icon name="warn" />
        <p className="ui-frame-words">{failedWords}</p>
        {onRetry ? <Button kind="main" icon="retry" onClick={onRetry} part="retry">Try again</Button> : null}
      </div>
    );
  }
  return (
    <div className="ui-frame-state" data-part="page-notfound">
      <h1 className="ui-frame-title">{notFoundTitle}</h1>
      <p className="ui-frame-words">{notFoundWords}</p>
      <a className="ui-btn" data-kind="main" href={homeHref}>{homeWords}</a>
    </div>
  );
}
