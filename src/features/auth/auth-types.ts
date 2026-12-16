import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

export type AuthProfile = {
  id: string;
  full_name: string;
  role: 'pt' | 'client';
};
export type ClientLink = {
  id: string;
  user_id: string | null;
  pt_id: string;
  status: 'active' | 'paused' | 'inactive';
  archived_at: string | null;
};
export type AuthStatus =
  | 'disabled'
  | 'loading'
  | 'signedOut'
  | 'ready'
  | 'unlinked'
  | 'error'
  | 'recovery';
export interface AuthState {
  status: AuthStatus;
  session: Session | null;
  profile: AuthProfile | null;
  error: string | null;
}

type SignUp = (
  email: string,
  password: string,
  fullName: string
) => Promise<{ needsConfirmation: boolean }>;

export interface AuthService {
  getSession(): Promise<Session | null>;
  subscribe(
    callback: (event: AuthChangeEvent, session: Session | null) => void
  ): () => void;
  loadIdentity(
    userId: string,
    signal: AbortSignal
  ): Promise<{ profile: AuthProfile | null; client: ClientLink | null }>;
  signIn(email: string, password: string): Promise<Session>;
  signUp: SignUp;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo?: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
}

export interface AuthActions {
  signIn(email: string, password: string): Promise<void>;
  signUp: SignUp;
  signInWithGoogle(): Promise<void>;
  signOut(): Promise<void>;
  requestPasswordReset(email: string, redirectTo?: string): Promise<void>;
  updatePassword(password: string): Promise<void>;
}
export type AuthContextValue = AuthActions & { state: AuthState };
