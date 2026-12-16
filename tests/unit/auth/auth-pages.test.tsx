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
  ResetPasswordPage,
  SignUpPage
} from '@/src/features/auth/pages/index';
import {
  validateEmail,
  validateNewPassword,
  validateSignUp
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
    signUp: vi.fn(),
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
    expect(markup).toContain('href="/signup"');
    const loading = render(<LoginPage />, { status: 'loading' });
    expect(loading).toContain('Đang kiểm tra tài khoản');
    expect(loading).not.toContain('<form');
  });

  it('renders all signup fields and a return to login', () => {
    const markup = render(<SignUpPage />);
    expect(markup).toContain('Tạo tài khoản');
    expect(markup).toContain('autoComplete="name"');
    expect(markup).toContain('autoComplete="email"');
    expect(markup.match(/autoComplete="new-password"/g)).toHaveLength(2);
    expect(markup).toContain('href="/login"');
    expect(render(<SignUpPage />, { status: 'loading' })).not.toContain(
      '<form'
    );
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
  it('identifies the first signup field that needs correction', () => {
    expect(validateSignUp(' ', '', '', '')?.field).toBe('fullName');
    expect(validateSignUp('Tên', 'invalid@', '', '')?.field).toBe('email');
    expect(
      validateSignUp('Tên', 'user@example.test', 'short', 'short')?.field
    ).toBe('password');
    expect(
      validateSignUp('Tên', 'user@example.test', 'password', '')?.field
    ).toBe('confirmation');
    expect(
      validateSignUp(' Tên ', ' user@example.test ', 'password', 'password')
    ).toBeNull();
  });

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
