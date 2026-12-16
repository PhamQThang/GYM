import { lazy } from 'react';
import { useAuth } from '../../auth/auth-context';
import { AuthFrame, AuthNotice } from '../../auth/pages/AuthFrame';
import { showToast } from '../../../shared/lib/toast';
import { TrackerLoadingScreen } from '../../../shared/ui/TrackerLoadingScreen';
import { useTrackerSync } from '../model/useTrackerSync';
import { downloadTrackerBackup } from './download-tracker-backup';

const TrackerLayout = lazy(() => import('./TrackerLayout'));
const button =
  'rounded-lg border border-[var(--color-border)] px-3 py-2 text-xs font-semibold hover:bg-[var(--color-card-hover)]';
const statusText = {
  saved: null,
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
  const { status, draftStored, retry, reload } = useTrackerSync(owner, name);

  const disconnect = () => {
    void signOut().then(
      () => showToast('Đã đăng xuất.'),
      () => showToast('Chưa thể xác nhận đăng xuất.', 'error')
    );
  };

  if (status === 'loading') return <TrackerLoadingScreen />;

  if (status === 'unavailable') {
    return (
      <AuthFrame title="Tracker cá nhân">
        <AuthNotice error>
          Không mở được dữ liệu Supabase. Vui lòng thử lại.
        </AuthNotice>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} onClick={reload}>
            Tải lại
          </button>
          <button type="button" className={button} onClick={disconnect}>
            Đăng xuất
          </button>
        </div>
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
      onSignOut={disconnect}
      connection={
        connectionStatus && (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted">
            <span role="status">{connectionStatus}</span>
            {status === 'failed' && (
              <div className="flex flex-wrap gap-2">
                <button type="button" className={button} onClick={retry}>
                  Thử lại
                </button>
                {!draftStored && (
                  <button
                    type="button"
                    className={button}
                    onClick={downloadTrackerBackup}
                  >
                    Xuất bản đang sửa
                  </button>
                )}
              </div>
            )}
            {status === 'conflict' && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={button}
                  onClick={downloadTrackerBackup}
                >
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
              </div>
            )}
          </div>
        )
      }
    />
  );
}
