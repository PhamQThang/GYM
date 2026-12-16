import type { ReactNode } from 'react';
import { Dumbbell, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';

export function AuthFrame({
  title,
  description,
  aside,
  children
}: {
  title: string;
  description?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const split = Boolean(aside);
  return (
    <main
      className={`flex min-h-dvh items-center justify-center bg-[var(--color-app-bg)] text-[var(--color-text-main)] ${split ? 'p-3 sm:p-6 lg:p-8' : 'px-4 py-10'}`}
    >
      <div
        className={
          split
            ? 'grid w-full max-w-6xl overflow-hidden rounded-[1.75rem] border border-[var(--color-border)] bg-[var(--color-panel-bg)] shadow-2xl lg:grid-cols-[1.08fr_1fr]'
            : 'w-full max-w-md'
        }
      >
        {aside}
        <section
          className={
            split
              ? 'mx-auto flex w-full min-w-0 max-w-[31rem] flex-col justify-center px-5 py-6 sm:px-9 lg:px-10 lg:py-8'
              : 'w-full rounded-3xl border border-[var(--color-border)] bg-[var(--color-panel-bg)] p-6 shadow-2xl sm:p-8'
          }
          aria-labelledby="auth-title"
        >
          <div
            className={`flex items-center gap-3 text-[var(--color-primary)] ${split ? 'mb-5 lg:mb-7' : 'mb-8'}`}
          >
            <span
              className={
                split
                  ? 'grid size-9 place-items-center rounded-lg bg-[var(--color-primary)] text-black'
                  : ''
              }
            >
              <Dumbbell
                aria-hidden="true"
                className={split ? 'size-5' : 'size-7'}
              />
            </span>
            <span className="text-sm font-bold tracking-[0.2em]">
              PULSE / KINETIC
            </span>
          </div>
          <h1
            id="auth-title"
            className={
              split
                ? 'text-3xl font-extrabold tracking-tight sm:text-4xl'
                : 'text-2xl font-bold'
            }
          >
            {title}
          </h1>
          {description && (
            <p
              className={`text-sm leading-6 text-[var(--color-text-muted)] ${split ? 'mt-2' : 'mt-3 mb-6'}`}
            >
              {description}
            </p>
          )}
          <div className={`${split ? 'mt-5' : 'mt-6'} space-y-5`}>
            {children}
          </div>
        </section>
      </div>
    </main>
  );
}

export function AuthNotice({
  children,
  error = false
}: {
  children: ReactNode;
  error?: boolean;
}) {
  return (
    <p
      role={error ? 'alert' : 'status'}
      className={`rounded-xl border p-4 text-sm leading-6 ${error ? 'border-red-400/30 bg-red-400/10 text-red-300' : 'border-[var(--color-border)] bg-[var(--color-card-bg)] text-[var(--color-text-muted)]'}`}
    >
      {children}
    </p>
  );
}

export function AuthLoading() {
  return (
    <div
      role="status"
      className="flex items-center gap-3 py-4 text-sm text-[var(--color-text-muted)]"
    >
      <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
      Đang kiểm tra tài khoản…
    </div>
  );
}

export function LoginLink() {
  return (
    <Link
      to="/login"
      className="inline-flex min-h-11 items-center font-semibold text-sm text-[var(--color-primary)] hover:underline"
    >
      Về trang đăng nhập
    </Link>
  );
}
