import { lazy, useState } from 'react';
import { useAuth } from '../../auth/auth-context';
import { AuthFrame, AuthLoading, AuthNotice } from '../../auth/pages/AuthFrame';
import { exportData } from '../model/data-management';
import { useTrackerSync } from '../model/useTrackerSync';

const TrackerLayout = lazy(() => import('./TrackerLayout'));
const button =
  'rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-card-hover)]';
const statusText = {
  saved: 'Đã đồng bộ Supabase',
  pending: 'Chờ đồng bộ…',
  conflict: 'Bản Supabase đã đổi trên một phiên khác.'
};

export default function TrackerWorkspace({
  owner,
  name
}: {
  owner: string;
  name: string;
}) {
  const { signOut } = useAuth();
  const [error, setError] = useState<string>();
  const { status, draftStored, retry, reload } = useTrackerSync(owner, name);

  const disconnect = () => {
    void signOut().catch(() =>
      setError('Chưa thể đăng xuất. Vui lòng thử lại.')
    );
  };

  if (status === 'loading' || status === 'unavailable') {
    return (
      <AuthFrame title="Tracker cá nhân">
        {status === 'loading' ? (
          <AuthLoading />
        ) : (
          <AuthNotice error>
            Không mở được dữ liệu Supabase. Vui lòng thử lại.
          </AuthNotice>
        )}
        {error && <AuthNotice error>{error}</AuthNotice>}
        {status !== 'loading' && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} onClick={reload}>
              Tải lại
            </button>
            <button type="button" className={button} onClick={disconnect}>
              Đăng xuất
            </button>
          </div>
        )}
      </AuthFrame>
    );
  }

  const connectionStatus =
    status === 'failed'
      ? draftStored
        ? 'Chưa đồng bộ. Đã giữ bản nháp trên máy.'
        : 'Chưa đồng bộ. Bản chỉnh sửa chỉ còn trong tab này.'
      : statusText[status];

  return (
    <TrackerLayout
      syncStatus={status}
      connection={
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] px-4 py-1.5 text-xs sm:py-2">
          <span role="status">{error ?? connectionStatus}</span>
          <div className="flex flex-wrap gap-2">
            {status === 'failed' && (
              <>
                <button type="button" className={button} onClick={retry}>
                  Thử lại
                </button>
                {!draftStored && (
                  <button type="button" className={button} onClick={exportData}>
                    Xuất bản đang sửa
                  </button>
                )}
              </>
            )}
            {status === 'conflict' && (
              <>
                <button type="button" className={button} onClick={exportData}>
                  Xuất bản đang sửa
                </button>
                <button
                  type="button"
                  className={button}
                  onClick={() => {
                    if (
                      window.confirm(
                        'Tải bản Supabase và bỏ các chỉnh sửa chưa đồng bộ trên máy này?'
                      )
                    )
                      reload();
                  }}
                >
                  Tải bản Supabase
                </button>
              </>
            )}
            <button type="button" className={button} onClick={disconnect}>
              Đăng xuất
            </button>
          </div>
        </div>
      }
    />
  );
}
