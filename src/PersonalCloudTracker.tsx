import { useEffect, useRef, useState } from 'react';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthProvider } from './features/auth/AuthProvider';
import { useAuth } from './features/auth/auth-context';
import { AuthFrame, AuthLoading, AuthNotice } from './features/auth/pages/AuthFrame';
import { AuthCallbackPage, ForgotPasswordPage, LoginPage, ResetPasswordPage } from './features/auth/pages';
import LocalTracker from './LocalTracker';
import { createBackupPayload, exportData } from './lib/data-management';
import { openPersonalTracker, PersonalTrackerConflict, readPersonalTrackerBackup, savePersonalTracker,
  type PersonalTrackerBackup, type PersonalTrackerWorkspace } from './lib/repositories/personal-tracker';
import { useAppStore } from './lib/store';
import { supabase } from './lib/supabase';

type Draft = { revision: number; backup: PersonalTrackerBackup };
type Status = 'loading' | 'unavailable' | 'saved' | 'pending' | 'failed' | 'conflict';
const button = 'rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-card-hover)]';
const workspaceKey = 'pulse-personal-cloud-workspace';
const statusText = {
  saved: 'Đã đồng bộ Supabase',
  pending: 'Đang đồng bộ…',
  failed: 'Đang giữ bản chỉnh sửa trên máy.',
  conflict: 'Bản Supabase đã đổi trên một phiên khác.',
};

function draftKey(owner: string, workspace: PersonalTrackerWorkspace) {
  return workspace === 'demo' ? `pulse-personal-cloud:demo:${owner}` : `pulse-personal-cloud:${owner}`;
}

function localDraft(owner: string, workspace: PersonalTrackerWorkspace): Draft | null {
  try {
    const value: Draft = JSON.parse(sessionStorage.getItem(draftKey(owner, workspace)) ?? 'null');
    return value && Number.isSafeInteger(value.revision) && value.revision > 0 && value.backup ? value : null;
  } catch {
    return null;
  }
}

function keepDraft(owner: string, workspace: PersonalTrackerWorkspace, draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(draftKey(owner, workspace), JSON.stringify(draft));
    else sessionStorage.removeItem(draftKey(owner, workspace));
  } catch {
    // The open tracker still holds the changes if the browser disallows storage.
  }
}

function TrackerWorkspace({ owner, name, workspace, reload, switchWorkspace }: {
  owner: string;
  name: string;
  workspace: PersonalTrackerWorkspace;
  reload: () => void;
  switchWorkspace: () => void;
}) {
  const { signOut } = useAuth();
  const [status, setStatus] = useState<Status>('loading');
  const [error, setError] = useState<string>();
  const retry = useRef<() => void>(() => {});

  useEffect(() => {
    const request = new AbortController();
    let stop = () => {};
    let timeout: ReturnType<typeof setTimeout> | undefined;
    let pending: PersonalTrackerBackup | null = null;
    let revision = 0;
    let busy = false;
    let conflicted = false;

    function queue() {
      clearTimeout(timeout);
      timeout = setTimeout(() => void flush(), 500);
    }

    async function flush() {
      if (busy || conflicted || !pending || request.signal.aborted) return;
      busy = true;
      const backup = pending;
      setStatus('pending');
      try {
        revision = await savePersonalTracker(supabase, owner, backup, revision, request.signal, workspace);
        if (request.signal.aborted) return;
        if (pending === backup) pending = null;
        keepDraft(owner, workspace, pending ? { revision, backup: pending } : null);
        setStatus(pending ? 'pending' : 'saved');
        if (pending) queue();
      } catch (cause) {
        if (request.signal.aborted) return;
        conflicted = cause instanceof PersonalTrackerConflict;
        setStatus(conflicted ? 'conflict' : 'failed');
      } finally {
        busy = false;
      }
    }

    async function start() {
      const remote = await openPersonalTracker(supabase, owner, name, request.signal, workspace);
      if (request.signal.aborted) return;
      if (!remote) {
        setStatus('unavailable');
        return;
      }
      const stored = localDraft(owner, workspace);
      revision = stored?.revision ?? remote.revision;
      pending = stored?.backup ?? null;
      useAppStore.getState().importState(readPersonalTrackerBackup(pending ?? remote.payload));
      conflicted = revision !== remote.revision;
      setStatus(conflicted ? 'conflict' : pending ? 'pending' : 'saved');
      stop = useAppStore.subscribe(next => {
        pending = createBackupPayload(next);
        keepDraft(owner, workspace, { revision, backup: pending });
        if (!conflicted) {
          setStatus('pending');
          queue();
        }
      });
      if (pending && !conflicted) queue();
    }

    const retrySync = () => void flush();
    retry.current = retrySync;
    window.addEventListener('online', retrySync);
    void start().catch(() => {
      if (!request.signal.aborted) setStatus('unavailable');
    });
    return () => {
      request.abort();
      clearTimeout(timeout);
      stop();
      window.removeEventListener('online', retrySync);
    };
  }, [owner, name, workspace]);

  const disconnect = () => {
    void signOut().catch(() => setError('Chưa thể đăng xuất. Vui lòng thử lại.'));
  };

  if (status === 'loading' || status === 'unavailable') {
    return <AuthFrame title="Tracker cá nhân">
      {status === 'loading' ? <AuthLoading /> : <AuthNotice error>Không mở được dữ liệu Supabase. Vui lòng thử lại.</AuthNotice>}
      {error && <AuthNotice error>{error}</AuthNotice>}
      {status !== 'loading' && <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={reload}>Tải lại</button>
        <button type="button" className={button} onClick={switchWorkspace}>
          {workspace === 'demo' ? 'Dữ liệu cá nhân' : 'Mở demo'}
        </button>
        <button type="button" className={button} onClick={disconnect}>Đăng xuất</button>
      </div>}
    </AuthFrame>;
  }

  return <LocalTracker connection={
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-2 text-xs">
      <span role="status">{workspace === 'demo' && 'Demo cá nhân · '}{error ?? statusText[status]}</span>
      <div className="flex flex-wrap gap-2">
        {status === 'failed' && <button type="button" className={button} onClick={() => retry.current()}>Thử lại</button>}
        {status === 'conflict' && <>
          <button type="button" className={button} onClick={exportData}>Xuất bản đang sửa</button>
          <button type="button" className={button} onClick={() => {
            if (!window.confirm('Tải bản Supabase và bỏ các chỉnh sửa chưa đồng bộ trên máy này?')) return;
            keepDraft(owner, workspace, null);
            reload();
          }}>Tải bản Supabase</button>
        </>}
        <button type="button" className={button} onClick={switchWorkspace}>
          {workspace === 'demo' ? 'Dữ liệu cá nhân' : 'Mở demo'}
        </button>
        <button type="button" className={button} onClick={disconnect}>Đăng xuất</button>
      </div>
    </div>
  } />;
}

function PersonalAccount({ workspace, switchWorkspace }: {
  workspace: PersonalTrackerWorkspace;
  switchWorkspace: () => void;
}) {
  const { state, signOut } = useAuth();
  const [attempt, setAttempt] = useState(0);
  if (state.status === 'signedOut') return <Navigate replace to="/login" />;
  if (state.status === 'recovery') return <Navigate replace to="/reset-password" />;
  if (state.status === 'loading') return <AuthFrame title="Tracker cá nhân"><AuthLoading /></AuthFrame>;
  const user = state.session?.user;
  if (!user?.email_confirmed_at || (state.status !== 'ready' && state.status !== 'unlinked')) {
    return <AuthFrame title="Tracker cá nhân">
      <AuthNotice error>Vui lòng đăng nhập bằng tài khoản Supabase đã xác minh.</AuthNotice>
      <button type="button" className={button} onClick={() => void signOut().catch(() => {})}>Đăng xuất</button>
    </AuthFrame>;
  }
  return <TrackerWorkspace key={user.id + ':' + workspace + ':' + attempt} owner={user.id}
    name={state.profile?.full_name ?? ''} workspace={workspace}
    reload={() => setAttempt(value => value + 1)} switchWorkspace={switchWorkspace} />;
}

function PersonalRoutes() {
  const navigate = useNavigate();
  const [workspace, setWorkspace] = useState<PersonalTrackerWorkspace>(() => {
    if (window.location.pathname === '/demo') return 'demo';
    try {
      return sessionStorage.getItem(workspaceKey) === 'demo' ? 'demo' : 'personal';
    } catch {
      return 'personal';
    }
  });
  useEffect(() => {
    try { sessionStorage.setItem(workspaceKey, workspace); }
    catch { /* Keep the current tab usable if browser storage is disabled. */ }
  }, [workspace]);
  const switchWorkspace = () => {
    setWorkspace(current => current === 'demo' ? 'personal' : 'demo');
    navigate('/', { replace: true });
  };

  return <Routes>
    <Route path="/login" element={<LoginPage personal />} />
    <Route path="/auth/callback" element={<AuthCallbackPage personal />} />
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/demo" element={<Navigate to="/" replace />} />
    <Route path="*" element={<PersonalAccount workspace={workspace} switchWorkspace={switchWorkspace} />} />
  </Routes>;
}

export default function PersonalCloudTracker() {
  return <AuthProvider enabled><PersonalRoutes /></AuthProvider>;
}
