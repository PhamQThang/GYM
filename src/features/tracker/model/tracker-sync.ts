import { MutationObserver, QueryObserver, type QueryClient } from '@tanstack/react-query';
import { PersonalTrackerConflict, type PersonalTrackerBackup } from '../api/personal-tracker';
import { trackerMutation, trackerQuery, type TrackerSnapshot } from '../api/tracker-query';
import { createBackupPayload } from './data-management';
import { readTrackerDraft, writeTrackerDraft } from './tracker-draft';
import { useTrackerStore } from './tracker-store';

export type TrackerSyncStatus = 'loading' | 'unavailable' | 'saved' | 'pending' | 'failed' | 'conflict';

export function connectTracker(queryClient: QueryClient, owner: string, name: string, report: (status: TrackerSyncStatus) => void) {
  const request = new AbortController();
  const { signal } = request;
  let revision: number | undefined;
  let pending: PersonalTrackerBackup | null = null;
  let busy = false;
  let conflicted = false;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let stopEditing: (() => void) | undefined;

  const options = trackerQuery(owner, name);
  const observer = new QueryObserver(queryClient, {
    ...options,
    refetchOnWindowFocus: () => !pending && !busy,
    refetchOnReconnect: () => !pending && !busy,
  });
  const writer = new MutationObserver(queryClient, trackerMutation(owner));

  function queue() {
    clearTimeout(timeout);
    timeout = setTimeout(() => void flush(), 500);
  }

  function rememberPending() {
    if (revision !== undefined) writeTrackerDraft(owner, pending && { revision, backup: pending });
  }

  async function flush() {
    if (revision === undefined || busy || conflicted || !pending || signal.aborted) return;
    busy = true;
    const backup = pending;
    report('pending');
    try {
      await queryClient.cancelQueries({ queryKey: options.queryKey, exact: true });
      signal.throwIfAborted();
      const saved = await writer.mutate({ backup, revision, signal });
      if (signal.aborted) return;

      revision = saved.revision;
      if (pending === backup) pending = null;
      rememberPending();
      queryClient.setQueryData(options.queryKey, saved);
      report(pending ? 'pending' : 'saved');
      if (pending) queue();
    } catch (error) {
      if (signal.aborted) return;
      conflicted = error instanceof PersonalTrackerConflict;
      report(conflicted ? 'conflict' : 'failed');
    } finally {
      busy = false;
    }
  }

  function loadEditor(snapshot: TrackerSnapshot) {
    stopEditing?.();
    useTrackerStore.getState().importState(snapshot.data);
    stopEditing = useTrackerStore.subscribe(next => {
      pending = createBackupPayload(next);
      rememberPending();
      if (!conflicted) {
        report('pending');
        queue();
      }
    });
    report(conflicted ? 'conflict' : pending ? 'pending' : 'saved');
  }

  function receive(remote: TrackerSnapshot) {
    if (revision === undefined) {
      const draft = readTrackerDraft(owner);
      revision = draft?.revision ?? remote.revision;
      pending = draft?.backup ?? null;
      conflicted = revision !== remote.revision;
      loadEditor({ revision, data: pending?.data ?? remote.data });
      if (pending && !conflicted) queue();
    } else if (remote.revision > revision && !busy) {
      if (pending) {
        conflicted = true;
        report('conflict');
      } else {
        revision = remote.revision;
        loadEditor(remote);
      }
    }
  }

  function syncResult(result: ReturnType<typeof observer.getCurrentResult>) {
    if (result.data) receive(result.data);
    else if (revision === undefined) report(result.isError ? 'unavailable' : 'loading');
  }

  const stopQuery = observer.subscribe(syncResult);
  syncResult(observer.getCurrentResult());
  window.addEventListener('online', flush);

  return {
    retry: flush,
    async reload() {
      const edits = pending;
      const result = await observer.refetch();
      if (signal.aborted || !result.isSuccess || !result.data || pending !== edits || !conflicted) return;

      pending = null;
      conflicted = false;
      revision = result.data.revision;
      rememberPending();
      loadEditor(result.data);
    },
    stop() {
      request.abort();
      stopQuery();
      stopEditing?.();
      writer.reset();
      clearTimeout(timeout);
      window.removeEventListener('online', flush);
    },
  };
}
