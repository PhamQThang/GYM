import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import BottomNav from './BottomNav';
import Header from './Header';
import type { TrackerSyncStatus } from '../model/tracker-sync';
import { shiftDateKey, toLocalDateKey } from '../model/analytics';
import { DashboardLayout } from '../../../shared/ui/DashboardLayout';
import TrackerOverview from '../../overview/ui/TrackerOverview';
import TrackerWorkout from '../../workout/ui/TrackerWorkout';
import TrackerNutrition from '../../nutrition/ui/TrackerNutrition';
import TrackerHistory from '../../history/ui/TrackerHistory';
import Settings from '../../settings/ui/Settings';
import { ROUTES, WORKOUT_TABS } from '../../../shared/routing/navigation';

const TrackerProgress = lazy(() => import('../../progress/ui/TrackerProgress'));

export default function TrackerLayout({
  connection,
  syncStatus,
  onSignOut
}: {
  connection: ReactNode;
  syncStatus: TrackerSyncStatus;
  onSignOut?: () => void;
}) {
  const [today, setToday] = useState(() => toLocalDateKey(new Date()));
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      const now = new Date();
      const date = toLocalDateKey(now);
      const midnight = Date.parse(shiftDateKey(date, 1) + 'T00:00:00+07:00');
      setToday(date);
      clearTimeout(timer);
      timer = setTimeout(refresh, Math.max(1, midnight - now.getTime()));
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  return (
    <DashboardLayout
      sidebar={<Sidebar />}
      header={<Header today={today} connection={connection} />}
      mobileNav={<BottomNav />}
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center min-h-[50vh]">
            <div className="w-8 h-8 md:w-10 md:h-10 border-4 border-[var(--color-primary)] border-t-transparent rounded-full animate-spin"></div>
          </div>
        }
      >
        <Routes>
          <Route
            path={ROUTES.overview}
            element={<TrackerOverview today={today} />}
          />
          {WORKOUT_TABS.map(({ path }) => (
            <Route
              key={path}
              path={path}
              element={<TrackerWorkout syncStatus={syncStatus} />}
            />
          ))}
          <Route
            path={ROUTES.nutrition}
            element={<TrackerNutrition today={today} />}
          />
          <Route path={ROUTES.progress} element={<TrackerProgress />} />
          <Route path={ROUTES.history} element={<TrackerHistory />} />
          <Route
            path={ROUTES.settings}
            element={<Settings onSignOut={onSignOut} />}
          />
          <Route path="*" element={<Navigate to={ROUTES.overview} replace />} />
        </Routes>
      </Suspense>
    </DashboardLayout>
  );
}
