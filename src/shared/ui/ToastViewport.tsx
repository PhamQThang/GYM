import { useEffect } from 'react';
import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import { dismissToast, useToastStore, type Toast } from '../lib/toast';

const appearance = {
  success: { Icon: CircleCheck, color: 'text-emerald-400' },
  error: { Icon: CircleAlert, color: 'text-red-400' },
  info: { Icon: Info, color: 'text-primary' }
};

function ToastCard({ toast }: { toast: Toast }) {
  const { Icon, color } = appearance[toast.type];
  return (
    <div className="flex items-start gap-3 rounded-xl border border-border bg-panel-bg px-4 py-3 text-sm text-text-main shadow-lg">
      <Icon aria-hidden="true" className={`mt-0.5 size-5 shrink-0 ${color}`} />
      <p className="min-w-0 flex-1 break-words">{toast.message}</p>
      <button
        type="button"
        aria-label="Đóng thông báo"
        onClick={() => dismissToast(toast)}
        className="pointer-events-auto grid size-7 shrink-0 place-items-center rounded-md text-text-muted hover:bg-card-hover hover:text-text-main"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
}

export function ToastViewport() {
  const toast = useToastStore();

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(
      () => dismissToast(toast),
      toast.type === 'error' ? 8000 : 4000
    );
    return () => window.clearTimeout(timeout);
  }, [toast]);

  return (
    <div className="pointer-events-none fixed inset-x-4 top-4 z-[70] ml-auto max-w-sm sm:top-6">
      <div aria-live="polite">
        {toast && toast.type !== 'error' && <ToastCard toast={toast} />}
      </div>
      <div aria-live="assertive">
        {toast?.type === 'error' && <ToastCard toast={toast} />}
      </div>
    </div>
  );
}
