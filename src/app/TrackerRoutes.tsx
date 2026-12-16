import { Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../features/auth/AuthProvider';
import { useAuth } from '../features/auth/auth-context';
import {
  AuthCallbackPage,
  ForgotPasswordPage,
  LoginPage,
  ResetPasswordPage,
  SignUpPage
} from '../features/auth/pages';
import {
  AuthFrame,
  AuthLoading,
  AuthNotice
} from '../features/auth/pages/AuthFrame';
import TrackerWorkspace from '../features/tracker/ui/TrackerWorkspace';

function PersonalAccount() {
  const { state, signOut } = useAuth();
  if (state.status === 'signedOut') return <Navigate replace to="/login" />;
  if (state.status === 'recovery')
    return <Navigate replace to="/reset-password" />;
  if (state.status === 'loading')
    return (
      <AuthFrame title="Tracker cá nhân">
        <AuthLoading />
      </AuthFrame>
    );
  const user = state.session?.user;
  if (
    !user?.email_confirmed_at ||
    (state.status !== 'ready' && state.status !== 'unlinked')
  ) {
    return (
      <AuthFrame title="Tracker cá nhân">
        <AuthNotice error>
          Vui lòng đăng nhập bằng tài khoản Supabase đã xác minh.
        </AuthNotice>
        <button
          type="button"
          className="rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-card-hover)]"
          onClick={() => void signOut().catch(() => {})}
        >
          Đăng xuất
        </button>
      </AuthFrame>
    );
  }
  return (
    <TrackerWorkspace
      key={user.id}
      owner={user.id}
      name={state.profile?.full_name ?? ''}
    />
  );
}

export default function TrackerRoutes() {
  return (
    <AuthProvider>
      <Suspense
        fallback={
          <AuthFrame title="Tracker cá nhân">
            <AuthLoading />
          </AuthFrame>
        }
      >
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          <Route path="/auth/callback" element={<AuthCallbackPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="*" element={<PersonalAccount />} />
        </Routes>
      </Suspense>
    </AuthProvider>
  );
}
