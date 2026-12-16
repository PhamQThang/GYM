import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { AuthFrame, AuthLoading, AuthNotice } from './AuthFrame';
import { LoginForm } from './LoginForm';
import { authActionError } from './form-validation';
import { GoogleSignInButton } from './GoogleSignInButton';

export function LoginPage() {
  const { state } = useAuth();

  if (state.status === 'recovery')
    return <Navigate to="/reset-password" replace />;
  if (state.session && state.status !== 'loading')
    return <Navigate to="/" replace />;
  return (
    <AuthFrame
      title="Tracker cá nhân"
      description="Đăng nhập để mở tracker cá nhân trên Supabase."
    >
      {state.error && (
        <AuthNotice error>{authActionError(new Error(state.error))}</AuthNotice>
      )}
      {state.status === 'loading' ? (
        <AuthLoading />
      ) : (
        <>
          <GoogleSignInButton />
          <details className="space-y-4">
            <summary className="cursor-pointer text-sm text-[var(--color-text-muted)]">
              Dùng email và mật khẩu
            </summary>
            <LoginForm />
          </details>
        </>
      )}
    </AuthFrame>
  );
}
