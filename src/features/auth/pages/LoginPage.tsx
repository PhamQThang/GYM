import { useState } from 'react';
import { Dumbbell } from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import trainingPhoto from '../assets/signup-training.webp';
import { TrackerLoadingScreen } from '../../../shared/ui/TrackerLoadingScreen';
import { LoginForm } from './LoginForm';
import { GoogleSignInButton } from './GoogleSignInButton';

export function LoginPage() {
  const { state } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  if (state.status === 'recovery')
    return <Navigate to="/reset-password" replace />;
  if (state.session && state.status !== 'loading')
    return <Navigate to="/" replace />;
  if (state.status === 'loading' && !submitting)
    return <TrackerLoadingScreen />;
  return (
    <main className="grid min-h-dvh bg-panel-bg text-text-main lg:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
      <div className="flex flex-col px-6 py-7 sm:px-10 lg:px-12 lg:py-9">
        <div className="mx-auto flex w-full max-w-[26rem] items-center gap-3 lg:mx-0">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary text-on-primary">
            <Dumbbell aria-hidden="true" className="size-5" />
          </span>
          <span className="text-sm font-bold tracking-wide">
            PULSE / KINETIC
          </span>
        </div>

        <section
          aria-labelledby="login-heading"
          className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col pt-10 pb-4 sm:justify-center sm:py-10"
        >
          <h1
            id="login-heading"
            className="mb-2 text-4xl font-bold tracking-tight sm:text-5xl"
          >
            Đăng nhập
          </h1>
          <p className="mb-7 text-sm leading-6 text-text-muted">
            Mở nhật ký tập luyện cá nhân của bạn.
          </p>

          <LoginForm busy={submitting} onBusyChange={setSubmitting} />

          <div className="my-5 flex items-center gap-3 text-xs text-text-muted">
            <span aria-hidden="true" className="h-px flex-1 bg-border" />
            hoặc
            <span aria-hidden="true" className="h-px flex-1 bg-border" />
          </div>
          <GoogleSignInButton disabled={submitting} />

          <p className="mt-4 text-center text-sm text-text-muted">
            Chưa có tài khoản?{' '}
            <Link
              to="/signup"
              className="inline-flex min-h-11 items-center rounded-sm font-semibold text-primary underline-offset-4 hover:underline"
            >
              Đăng ký
            </Link>
          </p>
        </section>
      </div>

      <aside className="relative isolate hidden items-end overflow-hidden bg-card-bg lg:flex">
        <img
          src={trainingPhoto}
          alt=""
          width={1122}
          height={1402}
          loading="lazy"
          className="absolute inset-0 -z-10 size-full object-cover object-[58%_center]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 -z-10 bg-linear-to-t from-black/90 via-black/5 to-transparent"
        />
        <div className="px-10 pt-20 pb-12 text-white xl:px-14 xl:pb-14">
          <p className="max-w-md border-l-2 border-white/60 pl-5 text-3xl leading-tight font-semibold tracking-tight text-balance xl:text-4xl">
            Tập luyện, dinh dưỡng và cân nặng.
          </p>
        </div>
      </aside>
    </main>
  );
}
