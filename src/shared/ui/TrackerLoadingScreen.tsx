import { Dumbbell } from 'lucide-react';

export function TrackerLoadingScreen() {
  return (
    <main className="grid min-h-dvh place-items-center bg-app-bg">
      <div role="status" className="grid justify-items-center gap-4">
        <span
          aria-hidden="true"
          className="grid size-12 place-items-center rounded-2xl border border-border bg-panel-bg text-primary"
        >
          <Dumbbell className="size-6" />
        </span>
        <span
          aria-hidden="true"
          className="h-0.5 w-8 rounded-full bg-primary/70 motion-safe:animate-pulse"
        />
        <span className="sr-only">Đang mở tracker…</span>
      </div>
    </main>
  );
}
