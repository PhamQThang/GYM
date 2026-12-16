import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode
} from 'react';
import { AuthContext } from './auth-context';
import { AuthController } from './auth-controller';
import { loadAuthService } from './auth-service';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [controller] = useState(() => new AuthController(loadAuthService));
  const state = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot
  );
  useEffect(() => controller.start(), [controller]);
  const value = useMemo(
    () => ({
      state,
      signIn: controller.signIn,
      signUp: controller.signUp,
      signInWithGoogle: controller.signInWithGoogle,
      signOut: controller.signOut,
      requestPasswordReset: controller.requestPasswordReset,
      updatePassword: controller.updatePassword
    }),
    [controller, state]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
