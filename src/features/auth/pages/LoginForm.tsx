import { useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { AuthNotice } from './AuthFrame';
import { authActionError, validateEmail } from './form-validation';
import { buttonClass, inputClass } from './form-styles';

export function LoginForm({
  busy,
  onBusyChange
}: {
  busy: boolean;
  onBusyChange: (busy: boolean) => void;
}) {
  const { signIn, state } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const message =
    error ?? (state.error && authActionError(new Error(state.error)));
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const invalid =
      validateEmail(email) ?? (!password ? 'Vui lòng nhập mật khẩu.' : null);
    if (invalid) {
      setError(invalid);
      return;
    }
    onBusyChange(true);
    setError(null);
    try {
      await signIn(email.trim(), password);
      setPassword('');
    } catch (cause: unknown) {
      setError(authActionError(cause));
    } finally {
      onBusyChange(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-4" aria-busy={busy}>
      {message && <AuthNotice error>{message}</AuthNotice>}
      <div>
        <label
          htmlFor="login-email"
          className="mb-1.5 block text-sm font-semibold"
        >
          Email
        </label>
        <div className="relative">
          <Mail
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-text-muted"
          />
          <input
            id="login-email"
            name="email"
            className={`${inputClass} pl-11 placeholder:text-text-muted`}
            type="email"
            autoComplete="username"
            autoCapitalize="none"
            spellCheck={false}
            placeholder="ban@example.com"
            required
            value={email}
            disabled={busy}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>
      </div>
      <div>
        <label
          htmlFor="login-password"
          className="mb-1.5 block text-sm font-semibold"
        >
          Mật khẩu
        </label>
        <div className="relative">
          <LockKeyhole
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-text-muted"
          />
          <input
            id="login-password"
            name="password"
            className={`${inputClass} pr-12 pl-11`}
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            required
            value={password}
            disabled={busy}
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
            disabled={busy}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute inset-y-0 right-0 grid min-w-12 cursor-pointer place-items-center rounded-xl text-text-muted hover:text-text-main disabled:opacity-50"
          >
            {showPassword ? (
              <EyeOff aria-hidden="true" className="size-[18px]" />
            ) : (
              <Eye aria-hidden="true" className="size-[18px]" />
            )}
          </button>
        </div>
        <div className="mt-1 flex justify-end">
          <Link
            to="/forgot-password"
            className="inline-flex min-h-8 items-center rounded-sm text-sm font-semibold text-primary underline-offset-4 hover:underline"
          >
            Quên mật khẩu?
          </Link>
        </div>
      </div>
      <button
        type="submit"
        disabled={busy}
        className={`${buttonClass} flex items-center justify-center gap-2.5`}
      >
        {busy ? 'Đang đăng nhập…' : 'Đăng nhập'}
        {busy ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <ArrowRight aria-hidden="true" className="size-4" />
        )}
      </button>
    </form>
  );
}
