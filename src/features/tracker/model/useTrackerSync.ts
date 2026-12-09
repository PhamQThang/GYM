import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { connectTracker, type TrackerSyncStatus } from './tracker-sync';

export function useTrackerSync(owner: string, name: string) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<TrackerSyncStatus>('loading');
  const connection = useRef<ReturnType<typeof connectTracker> | null>(null);

  useEffect(() => {
    const sync = connectTracker(queryClient, owner, name, setStatus);
    connection.current = sync;
    return () => {
      sync.stop();
      connection.current = null;
    };
  }, [queryClient, owner, name]);

  return {
    status,
    retry: () => void connection.current?.retry(),
    reload: () => void connection.current?.reload(),
  };
}
