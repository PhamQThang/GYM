import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { showToast } from '../../../shared/lib/toast';
import { connectTracker, type TrackerSyncState } from './tracker-sync';

export function useTrackerSync(owner: string, name: string) {
  const queryClient = useQueryClient();
  const [syncState, setSyncState] = useState<TrackerSyncState>({
    status: 'loading',
    draftStored: false
  });
  const connection = useRef<ReturnType<typeof connectTracker> | null>(null);

  useEffect(() => {
    const sync = connectTracker(
      queryClient,
      owner,
      name,
      setSyncState,
      (outcome) =>
        showToast(
          outcome === 'saved'
            ? 'Đã lưu thay đổi.'
            : 'Đã tải bản dữ liệu từ máy chủ.'
        )
    );
    connection.current = sync;
    return () => {
      sync.stop();
      connection.current = null;
    };
  }, [queryClient, owner, name]);

  return {
    ...syncState,
    retry: () => void connection.current?.retry(),
    reload: () => void connection.current?.reload()
  };
}
