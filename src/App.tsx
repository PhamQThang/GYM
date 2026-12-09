import { lazy, Suspense } from 'react';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';

const CloudApp = lazy(() => import('./CloudApp'));
const LocalTracker = lazy(() => import('./LocalTracker'));
const PersonalCloudTracker = lazy(() => import('./PersonalCloudTracker'));
const localTrackerEnabled = import.meta.env.VITE_LOCAL_TRACKER === 'true';
const personalCloudEnabled = import.meta.env.VITE_PERSONAL_TRACKER_CLOUD === 'true';
const configured = Boolean(import.meta.env.VITE_SUPABASE_URL &&
  (import.meta.env.VITE_SUPABASE_ANON_KEY || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY));

export default function App() {
  let content;

  if (personalCloudEnabled && configured) {
    content = <PersonalCloudTracker />;
  } else if (localTrackerEnabled && !personalCloudEnabled) {
    content = <LocalTracker />;
  } else if (configured) {
    content = <CloudApp />;
  } else {
    content = (
      <main className="mx-auto max-w-xl space-y-3 p-8">
        <h1 className="text-2xl font-bold">Ứng dụng chưa kết nối Supabase</h1>
        <p role="status">Thiếu cấu hình Supabase cho bản triển khai này.</p>
      </main>
    );
  }

  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Suspense fallback={<p role="status">Đang tải…</p>}>
          {content}
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
