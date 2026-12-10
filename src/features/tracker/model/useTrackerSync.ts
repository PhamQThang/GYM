import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { connectTracker, type TrackerSyncState } from './tracker-sync';

export function useTrackerSync(owner: string, name: string) {
  const queryClient = useQueryClient();
  const [syncState, setSyncState] = useState<TrackerSyncState>({
    status: 'loading',
    draftStored: false
  });
  const connection = useRef<ReturnType<typeof connectTracker> | null>(null);

  useEffect(() => {
    const sync = connectTracker(queryClient, owner, name, setSyncState);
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
