import {
  MutationObserver,
  QueryObserver,
  replaceEqualDeep,
  type QueryClient
} from '@tanstack/react-query';
import {
  PersonalTrackerConflict,
  type PersonalTrackerBackup
} from '../api/personal-tracker';
import {
  trackerMutation,
  trackerQuery,
  type TrackerSnapshot
} from '../api/tracker-query';
import { createBackupPayload } from './data-management';
import {
  clearTrackerDraft,
  readTrackerDraft,
  writeTrackerDraft,
  type TrackerDraft
} from './tracker-draft';
import { useTrackerStore } from './tracker-store';

export type TrackerSyncStatus =
  'loading' | 'unavailable' | 'saved' | 'pending' | 'failed' | 'conflict';

export type TrackerSyncState = {
  status: TrackerSyncStatus;
  draftStored: boolean;
};

export function connectTracker(
  queryClient: QueryClient,
  owner: string,
  name: string,
  report: (state: TrackerSyncState) => void,
  onOutcome?: (outcome: 'saved' | 'reloaded') => void
) {
  const request = new AbortController();
  const { signal } = request;
  let revision: number | undefined;
  let pending: PersonalTrackerBackup | null = null;
  let busy = false;
  let conflicted = false;
  let status: TrackerSyncStatus = 'loading';
  let draftStored = false;
  let draftRead = false;
  let recoveredDraft: TrackerDraft | undefined;
  let currentDraft: TrackerDraft | undefined;
  const draftId = crypto.randomUUID();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let stopEditing: (() => void) | undefined;

  const options = trackerQuery(owner, name);
  const observer = new QueryObserver(queryClient, {
    ...options,
    refetchOnWindowFocus: () => !pending && !busy,
    refetchOnReconnect: () => !pending && !busy
  });
  const writer = new MutationObserver(queryClient, trackerMutation(owner));

  function setStatus(next: TrackerSyncStatus) {
    status = next;
    report({ status, draftStored });
  }

  function queue() {
    clearTimeout(timeout);
    timeout = setTimeout(() => void flush(), 500);
  }

  function rememberPending() {
    draftStored = false;
    if (!pending) {
      if (currentDraft) void clearTrackerDraft(currentDraft);
      if (recoveredDraft) void clearTrackerDraft(recoveredDraft);
      currentDraft = undefined;
      recoveredDraft = undefined;
      return;
    }
    if (revision === undefined) return;

    const draft = {
      id: draftId,
      owner,
      changeId: crypto.randomUUID(),
      updatedAt: Date.now(),
      revision,
      backup: pending
    };
    currentDraft = draft;
    void writeTrackerDraft(draft).then((stored) => {
      if (signal.aborted || currentDraft !== draft) return;
      draftStored = stored;
      setStatus(status);
    });
  }

  async function flush() {
    if (
      revision === undefined ||
      busy ||
      conflicted ||
      !pending ||
      signal.aborted
    )
      return;
    busy = true;
    const backup = pending;
    setStatus('pending');
    try {
      await queryClient.cancelQueries({
        queryKey: options.queryKey,
        exact: true
      });
      signal.throwIfAborted();
      const expectedRevision = revision;
      const saved = await writer
        .mutate({ backup, revision: expectedRevision, signal })
        .catch(async (error: unknown) => {
          if (!(error instanceof PersonalTrackerConflict) || signal.aborted)
            throw error;
          // A previous request can commit even if the browser never receives the response.
          const latest = await observer.refetch();
          if (
            !latest.isSuccess ||
            latest.data.revision <= expectedRevision ||
            replaceEqualDeep(latest.data.data, backup.data) !== latest.data.data
          )
            throw error;
          return latest.data;
        });
      if (signal.aborted) return;

      revision = saved.revision;
      if (pending === backup) pending = null;
      rememberPending();
      queryClient.setQueryData(options.queryKey, saved);
      setStatus(pending ? 'pending' : 'saved');
      if (pending) queue();
    } catch (error) {
      if (signal.aborted) return;
      conflicted = error instanceof PersonalTrackerConflict;
      setStatus(conflicted ? 'conflict' : 'failed');
      return;
    } finally {
      busy = false;
    }
    if (!pending) onOutcome?.('saved');
  }

  function loadEditor(
    snapshot: TrackerSnapshot,
    initialStatus: TrackerSyncStatus = conflicted
      ? 'conflict'
      : pending
        ? 'pending'
        : 'saved'
  ) {
    stopEditing?.();
    useTrackerStore.getState().importState(snapshot.data);
    stopEditing = useTrackerStore.subscribe((next) => {
      pending = createBackupPayload(next);
      rememberPending();
      if (!conflicted) {
        setStatus('pending');
        queue();
      }
    });
    setStatus(initialStatus);
  }

  function receive(remote: TrackerSnapshot) {
    if (revision === undefined) {
      if (!draftRead) return;
      if (
        recoveredDraft &&
        remote.revision >= recoveredDraft.revision &&
        replaceEqualDeep(remote.data, recoveredDraft.backup.data) ===
          remote.data
      ) {
        void clearTrackerDraft(recoveredDraft);
        recoveredDraft = undefined;
        draftStored = false;
      }
      revision = recoveredDraft?.revision ?? remote.revision;
      pending = recoveredDraft?.backup ?? null;
      conflicted = revision !== remote.revision;
      loadEditor({ revision, data: pending?.data ?? remote.data });
      if (pending && !conflicted) queue();
    } else if (remote.revision > revision && !busy) {
      if (
        pending &&
        replaceEqualDeep(remote.data, pending.data) !== remote.data
      ) {
        conflicted = true;
        setStatus('conflict');
      } else {
        revision = remote.revision;
        pending = null;
        conflicted = false;
        rememberPending();
        loadEditor(remote);
      }
    }
  }

  function syncResult(result: ReturnType<typeof observer.getCurrentResult>) {
    if (result.data) receive(result.data);
    else if (revision === undefined && draftRead) {
      if (recoveredDraft) {
        revision = recoveredDraft.revision;
        pending = recoveredDraft.backup;
        loadEditor({ revision, data: pending.data }, 'failed');
        if (!result.isPaused) queue();
      } else {
        setStatus(result.isError ? 'unavailable' : 'loading');
      }
    }
  }

  const stopQuery = observer.subscribe(syncResult);
  syncResult(observer.getCurrentResult());
  void readTrackerDraft(owner).then((recovered) => {
    if (signal.aborted) return;
    draftRead = true;
    recoveredDraft = recovered?.draft;
    draftStored = recovered?.durable ?? false;
    syncResult(observer.getCurrentResult());
  });
  window.addEventListener('online', flush);

  return {
    retry: flush,
    async reload() {
      const edits = pending;
      const result = await observer.refetch();
      if (
        signal.aborted ||
        !result.isSuccess ||
        !result.data ||
        pending !== edits ||
        !conflicted
      )
        return;

      pending = null;
      conflicted = false;
      revision = result.data.revision;
      rememberPending();
      loadEditor(result.data);
      onOutcome?.('reloaded');
    },
    stop() {
      request.abort();
      stopQuery();
      stopEditing?.();
      writer.reset();
      clearTimeout(timeout);
      window.removeEventListener('online', flush);
    }
  };
}
