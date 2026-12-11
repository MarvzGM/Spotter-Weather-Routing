// /trip?… — a shared trip (plan T8). The link holds only the trip's inputs (no database): they are read with the same
// rules as the form and re-planned live, so the trip shows with today's forecast. A passed departure plans from now
// and says so (the planner's note). A link that fails the checks shows the not-valid page. Labels are only ever
// rendered as text (React escapes them), never as HTML.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PageFrame } from '../../shared/ui';
import { readTripQuery } from '../../entities/trip';
import PlannerPage from './PlannerPage';

export const NOT_VALID_WORDS = 'This share link is not valid — plan a new trip';

export default function SharedTripPage() {
  const [params] = useSearchParams();
  const valid = useMemo(() => readTripQuery(params.toString(), new Date()).request !== null, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!valid) {
    return <PageFrame state="notfound" notFoundTitle="Link not valid" notFoundWords={NOT_VALID_WORDS} homeWords="Plan a trip" />;
  }
  return <PlannerPage />;
}
