import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  LoaderCircle,
  LockKeyhole,
  Mail,
  MailCheck,
  UserRound,
  type LucideIcon
} from 'lucide-react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../auth-context';
import trainingPhoto from '../assets/signup-training.webp';
import { AuthFrame, AuthLoading, AuthNotice } from './AuthFrame';
import { buttonClass, inputClass } from './form-styles';
import { authActionError, validateSignUp } from './form-validation';

const focusClass =
  'focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[var(--color-primary)]';

function TrainingPanel() {
  return (
    <div className="relative isolate flex min-h-28 items-end overflow-hidden bg-[var(--color-card-bg)] sm:min-h-36 lg:min-h-[42rem]">
      <img
        src={trainingPhoto}
        alt=""
        width={1122}
        height={1402}
        className="absolute inset-0 -z-10 size-full object-cover object-[center_12%] lg:object-center"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-t from-black via-black/5 to-transparent" />
      <div className="hidden px-10 pb-10 text-white lg:block xl:px-12 xl:pb-12">
        <p className="max-w-[12ch] text-[clamp(2.5rem,4.4vw,4rem)] leading-[1.04] font-extrabold tracking-tight">
          Nhật ký tập luyện của bạn.
        </p>
        <p className="mt-4 max-w-xs text-[0.95rem] leading-6 text-neutral-200">
          Ghi lại buổi tập, dinh dưỡng và cân nặng ở cùng một nơi.
        </p>
      </div>
    </div>
  );
}

function SignUpField({
  name,
  label,
  type = 'text',
  autoComplete,
  placeholder,
  icon: Icon,
  error
}: {
  name: string;
  label: string;
  type?: 'text' | 'email' | 'password';
  autoComplete: string;
  placeholder?: string;
  icon: LucideIcon;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const id = `signup-${name}`;
  const passwordLabel =
    name === 'confirmation' ? 'mật khẩu nhập lại' : 'mật khẩu';
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-[1.1rem] -translate-y-1/2 text-[var(--color-text-muted)]"
        />
        <input
          id={id}
          name={name}
          type={visible ? 'text' : type}
          autoComplete={autoComplete}
          autoCapitalize={name === 'fullName' ? 'words' : 'none'}
          spellCheck={false}
          minLength={isPassword ? 8 : undefined}
          placeholder={placeholder}
          required
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          className={`${inputClass} border-neutral-500 pl-11 placeholder:text-neutral-400 aria-invalid:border-red-400 ${isPassword ? 'pr-12' : ''}`}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={`${visible ? 'Ẩn' : 'Hiện'} ${passwordLabel}`}
            onClick={() => setVisible(!visible)}
            className={`absolute inset-y-0 right-0 grid min-w-12 cursor-pointer place-items-center rounded-xl text-[var(--color-text-muted)] hover:text-[var(--color-text-main)] ${focusClass}`}
          >
            {visible ? (
              <EyeOff aria-hidden="true" className="size-5" />
            ) : (
              <Eye aria-hidden="true" className="size-5" />
            )}
          </button>
        )}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 text-sm text-red-300"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function SignUpPage() {
  const { state, signUp } = useAuth();
  const [busy, setBusy] = useState(false);
  const [invalid, setInvalid] =
    useState<ReturnType<typeof validateSignUp>>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmationEmail, setConfirmationEmail] = useState<string | null>(
    null
  );
  const confirmationNotice = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (confirmationEmail) confirmationNotice.current?.focus();
  }, [confirmationEmail]);

  if (state.status === 'recovery')
    return <Navigate to="/reset-password" replace />;
  if (state.session && state.status !== 'loading')
    return <Navigate to="/" replace />;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const fullName = String(fields.get('fullName') ?? '').trim();
    const email = String(fields.get('email') ?? '').trim();
    const password = String(fields.get('password') ?? '');
    const confirmation = String(fields.get('confirmation') ?? '');
    const validation = validateSignUp(fullName, email, password, confirmation);
    setInvalid(validation);
    setError(null);
    if (validation) {
      const input = form.elements.namedItem(validation.field);
      if (input instanceof HTMLInputElement) input.focus();
      return;
    }

    setBusy(true);
    try {
      const result = await signUp(email, password, fullName);
      if (result.needsConfirmation) setConfirmationEmail(email);
    } catch (cause) {
      setError(authActionError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title={confirmationEmail ? 'Xác nhận email' : 'Tạo tài khoản'}
      description={
        confirmationEmail
          ? undefined
          : 'Đăng ký bằng email để bắt đầu ghi lại tiến độ tập luyện.'
      }
      aside={<TrainingPanel />}
    >
      {confirmationEmail ? (
        <>
          <div
            ref={confirmationNotice}
            tabIndex={-1}
            role="status"
            className="rounded-2xl border border-[var(--color-primary)]/25 bg-[var(--color-primary)]/5 p-5"
          >
            <MailCheck
              aria-hidden="true"
              className="mb-3 size-7 text-[var(--color-primary)]"
            />
            <p className="text-sm leading-6">
              Đã gửi email xác nhận tới{' '}
              <strong className="break-all">{confirmationEmail}</strong>. Hãy mở
              email để kích hoạt tài khoản.
            </p>
          </div>
          <Link
            to="/login"
            className={`${buttonClass} inline-flex items-center justify-center`}
          >
            Về trang đăng nhập
          </Link>
        </>
      ) : state.status === 'loading' && !busy ? (
        <AuthLoading />
      ) : (
        <>
          <form
            onSubmit={submit}
            onInput={() => setInvalid(null)}
            noValidate
            aria-busy={busy}
            className="space-y-5"
          >
            {error && <AuthNotice error>{error}</AuthNotice>}
            <fieldset disabled={busy} className="min-w-0 space-y-3.5">
              <SignUpField
                name="fullName"
                label="Họ và tên"
                autoComplete="name"
                placeholder="Nguyễn Minh Anh"
                icon={UserRound}
                error={
                  invalid?.field === 'fullName' ? invalid.message : undefined
                }
              />
              <SignUpField
                name="email"
                label="Email"
                type="email"
                autoComplete="email"
                placeholder="ban@example.com"
                icon={Mail}
                error={invalid?.field === 'email' ? invalid.message : undefined}
              />
              <SignUpField
                name="password"
                label="Mật khẩu"
                type="password"
                autoComplete="new-password"
                placeholder="Ít nhất 8 ký tự"
                icon={LockKeyhole}
                error={
                  invalid?.field === 'password' ? invalid.message : undefined
                }
              />
              <SignUpField
                name="confirmation"
                label="Nhập lại mật khẩu"
                type="password"
                autoComplete="new-password"
                icon={LockKeyhole}
                error={
                  invalid?.field === 'confirmation'
                    ? invalid.message
                    : undefined
                }
              />
            </fieldset>
            <button
              type="submit"
              disabled={busy}
              className={`${buttonClass} flex cursor-pointer items-center justify-center gap-2 motion-reduce:transition-none`}
            >
              {busy ? (
                <>
                  <LoaderCircle
                    aria-hidden="true"
                    className="size-4 motion-safe:animate-spin"
                  />{' '}
                  Đang đăng ký…
                </>
              ) : (
                <>
                  Đăng ký <ArrowRight aria-hidden="true" className="size-4" />
                </>
              )}
            </button>
          </form>
          <p className="border-t border-[var(--color-border)] pt-1.5 text-center text-sm text-[var(--color-text-muted)]">
            Đã có tài khoản?{' '}
            <Link
              to="/login"
              className={`inline-flex min-h-11 items-center rounded-sm font-semibold text-[var(--color-primary)] underline-offset-4 hover:underline ${focusClass}`}
            >
              Đăng nhập
            </Link>
          </p>
        </>
      )}
    </AuthFrame>
  );
}
