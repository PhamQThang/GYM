import { mutationOptions, queryOptions } from '@tanstack/react-query';
import type { PersistedAppData } from '../model/tracker-store';
import {
  openPersonalTracker,
  readPersonalTrackerBackup,
  savePersonalTracker,
  type PersonalTrackerBackup
} from './personal-tracker';

export type TrackerSnapshot = { revision: number; data: PersistedAppData };

export function trackerQuery(owner: string, name: string) {
  return queryOptions({
    queryKey: ['personal-tracker', owner] as const,
    staleTime: 30_000,
    gcTime: 0,
    retry: 1,
    queryFn: async ({ signal }): Promise<TrackerSnapshot> => {
      const { supabase } = await import('../../../shared/api/supabase');
      const row = await openPersonalTracker(supabase, owner, name, signal);
      if (!row) throw new Error('Không mở được dữ liệu Supabase.');
      return {
        revision: row.revision,
        data: readPersonalTrackerBackup(row.payload, owner)
      };
    }
  });
}

type TrackerWrite = {
  backup: PersonalTrackerBackup;
  revision: number;
  signal: AbortSignal;
};

export function trackerMutation(owner: string) {
  return mutationOptions({
    mutationKey: ['personal-tracker', owner, 'save'],
    gcTime: 0,
    retry: false,
    // The editor keeps its own draft and retries it when the connection returns.
    networkMode: 'always',
    mutationFn: async ({
      backup,
      revision,
      signal
    }: TrackerWrite): Promise<TrackerSnapshot> => {
      const { supabase } = await import('../../../shared/api/supabase');
      signal.throwIfAborted();
      const nextRevision = await savePersonalTracker(
        supabase,
        owner,
        backup,
        revision,
        signal
      );
      return { revision: nextRevision, data: backup.data };
    }
  });
}
