// Routes (plan T6a): every page is its own lazy chunk (route-level code splitting) inside a CrashGuard.
import { lazy, Suspense, type ComponentType, type LazyExoticComponent } from 'react';
import { createBrowserRouter, type RouteObject } from 'react-router-dom';
import { PageFrame } from '../shared/ui';
import { CrashGuard } from './CrashGuard';

const PlannerPage = lazy(() => import('../pages/planner/PlannerPage'));
const SharedTripPage = lazy(() => import('../pages/planner/SharedTripPage'));
const NotFoundPage = lazy(() => import('../pages/not-found/NotFoundPage'));

function guarded(Page: LazyExoticComponent<ComponentType>) {
  return (
    <CrashGuard>
      <Suspense fallback={<PageFrame state="loading" />}>
        <Page />
      </Suspense>
    </CrashGuard>
  );
}

export const routes: RouteObject[] = [
  { path: '/', element: guarded(PlannerPage) },
  { path: '/trip', element: guarded(SharedTripPage) },
  { path: '*', element: guarded(NotFoundPage) },
];

export function makeRouter() {
  return createBrowserRouter(routes);
}
