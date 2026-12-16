import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import { TrackerLoadingScreen } from '../../../shared/ui/TrackerLoadingScreen';
import { AuthFrame, AuthNotice, LoginLink } from './AuthFrame';

export function AuthCallbackPage() {
  const { state } = useAuth();
  if (state.status === 'recovery')
    return <Navigate to="/reset-password" replace />;
  if (state.status === 'loading') return <TrackerLoadingScreen />;
  if (state.session) return <Navigate to="/" replace />;
  return (
    <AuthFrame title="Xác minh tài khoản">
      <AuthNotice error>
        Chưa thể xác minh đường dẫn này. Đường dẫn có thể đã hết hạn hoặc đăng
        nhập chưa khả dụng. Hãy thử đăng nhập lại.
      </AuthNotice>
      <LoginLink />
    </AuthFrame>
  );
}
