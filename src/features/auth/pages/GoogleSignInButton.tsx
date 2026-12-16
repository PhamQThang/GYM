import { useState } from 'react';
import { ArrowUpRight, LoaderCircle } from 'lucide-react';
import { useAuth } from '../auth-context';
import { AuthNotice } from './AuthFrame';

export function GoogleSignInButton({
  disabled = false
}: {
  disabled?: boolean;
}) {
  const { signInWithGoogle } = useAuth();
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState(false);

  async function start() {
    if (disabled || redirecting) return;
    setError(false);
    setRedirecting(true);
    try {
      await signInWithGoogle();
    } catch {
      setError(true);
      setRedirecting(false);
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        className="relative flex min-h-12 w-full cursor-pointer items-center justify-center rounded-xl border border-border bg-panel-bg px-10 py-2.5 text-sm font-semibold text-text-main transition-colors hover:bg-card-hover disabled:cursor-not-allowed disabled:opacity-50"
        disabled={disabled || redirecting}
        aria-busy={redirecting}
        onClick={() => void start()}
      >
        {redirecting ? 'Đang mở Google…' : 'Tiếp tục với Google'}
        {redirecting ? (
          <LoaderCircle
            aria-hidden="true"
            className="absolute end-4 size-4 animate-spin text-text-muted"
          />
        ) : (
          <ArrowUpRight
            aria-hidden="true"
            className="absolute end-4 size-4 text-text-muted"
          />
        )}
      </button>
      {error && (
        <AuthNotice error>
          Chưa thể mở đăng nhập Google. Vui lòng thử lại.
        </AuthNotice>
      )}
    </div>
  );
}
