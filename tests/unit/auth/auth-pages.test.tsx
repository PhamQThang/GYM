import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { ReactNode } from 'react';
import { AuthContext } from '@/src/features/auth/auth-context';
import type {
  AuthContextValue,
  AuthState
} from '@/src/features/auth/auth-types';
import {
  AuthCallbackPage,
  LoginPage,
  ResetPasswordPage
} from '@/src/features/auth/pages/index';
import {
  validateEmail,
  validateNewPassword
} from '@/src/features/auth/pages/form-validation';

const signedOut: AuthState = {
  status: 'signedOut',
  session: null,
  profile: null,
  error: null
};

function render(page: ReactNode, overrides: Partial<AuthState> = {}) {
  const context: AuthContextValue = {
    state: { ...signedOut, ...overrides },
    signIn: vi.fn(),
    signOut: vi.fn(),
    requestPasswordReset: vi.fn(),
    signInWithGoogle: vi.fn(),
    updatePassword: vi.fn()
  };
  return renderToStaticMarkup(
    <MemoryRouter>
      <AuthContext.Provider value={context}>{page}</AuthContext.Provider>
    </MemoryRouter>
  );
}

describe('personal tracker authentication pages', () => {
  it('shows sign-in options once the account check is complete', () => {
    const markup = render(<LoginPage />);
    expect(markup).toContain('Tracker cá nhân');
    expect(markup).toContain('Tiếp tục với Google');
    expect(markup).toContain('autoComplete="current-password"');
    expect(markup).toContain('href="/forgot-password"');
    const loading = render(<LoginPage />, { status: 'loading' });
    expect(loading).toContain('Đang kiểm tra tài khoản');
    expect(loading).not.toContain('<form');
  });

  it('only shows the password update form in a recovery session', () => {
    expect(render(<ResetPasswordPage />, { status: 'ready' })).not.toContain(
      '<form'
    );
    expect(render(<ResetPasswordPage />, { status: 'recovery' })).toContain(
      'autoComplete="new-password"'
    );
  });

  it('shows safe errors and a way to return from a failed callback', () => {
    const error = 'https://secret.test?token=private-token';
    const callback = render(<AuthCallbackPage />, { status: 'error', error });
    expect(callback).toContain('Chưa thể xác minh');
    expect(callback).toContain('href="/login"');
    expect(callback).not.toContain('private-token');
    expect(render(<LoginPage />, { error })).not.toContain('private-token');
    expect(
      render(<LoginPage />, { error: 'Invalid login credentials' })
    ).toContain('Email hoặc mật khẩu không đúng.');
  });
});

describe('auth input validation', () => {
  it('validates email and a matching new password', () => {
    expect(validateEmail(' user@example.test ')).toBeNull();
    expect(validateEmail('user@')).not.toBeNull();
    expect(validateNewPassword('long password', 'long password')).toBeNull();
    expect(validateNewPassword('short', 'short')).not.toBeNull();
    expect(
      validateNewPassword('long password', 'other password')
    ).not.toBeNull();
  });
});
