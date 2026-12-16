import { lazy, Suspense, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { ErrorBoundary } from '../shared/ui/ErrorBoundary';
import { ToastViewport } from '../shared/ui/ToastViewport';
import { TrackerLoadingScreen } from '../shared/ui/TrackerLoadingScreen';

const TrackerRoutes = lazy(() => import('./TrackerRoutes'));
const configured = Boolean(
  import.meta.env.VITE_SUPABASE_URL &&
  (import.meta.env.VITE_SUPABASE_ANON_KEY ||
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY)
);

export default function App() {
  const [queryClient] = useState(() => new QueryClient());
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>
          <Suspense fallback={<TrackerLoadingScreen />}>
            {configured ? (
              <TrackerRoutes />
            ) : (
              <main className="mx-auto max-w-xl space-y-3 p-8">
                <h1 className="text-2xl font-bold">
                  Ứng dụng chưa kết nối Supabase
                </h1>
                <p role="status">
                  Thiếu cấu hình Supabase cho bản triển khai này.
                </p>
              </main>
            )}
          </Suspense>
        </BrowserRouter>
        <ToastViewport />
      </QueryClientProvider>
    </ErrorBoundary>
  );
}
