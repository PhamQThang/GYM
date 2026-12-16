import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  createEmptyPersonalTracker,
  PersonalTrackerConflict
} from '@/src/features/tracker/api/personal-tracker';
import {
  trackerQuery,
  type TrackerSnapshot
} from '@/src/features/tracker/api/tracker-query';
import { connectTracker } from '@/src/features/tracker/model/tracker-sync';
import type { TrackerDraft } from '@/src/features/tracker/model/tracker-draft';
import { useTrackerStore } from '@/src/features/tracker/model/tracker-store';

const { read, save, drafts } = vi.hoisted(() => ({
  read: vi.fn(),
  save: vi.fn(),
  drafts: new Map<string, TrackerDraft>()
}));

function latestDraft(owner: string) {
  return [...drafts.values()]
    .filter((draft) => draft.owner === owner)
    .sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

vi.mock('@/src/features/tracker/model/tracker-draft', () => ({
  async readTrackerDraft(owner: string) {
    const draft = latestDraft(owner);
    return draft ? { draft, durable: true } : null;
  },
  async writeTrackerDraft(draft: TrackerDraft) {
    drafts.set(draft.id, draft);
    return true;
  },
  async clearTrackerDraft(draft: TrackerDraft) {
    if (drafts.get(draft.id)?.changeId === draft.changeId)
      drafts.delete(draft.id);
  }
}));

vi.mock('@/src/features/tracker/api/tracker-query', async (importOriginal) => {
  const original =
    await importOriginal<
      typeof import('@/src/features/tracker/api/tracker-query')
    >();
  return {
    trackerQuery: (owner: string, name: string) => ({
      ...original.trackerQuery(owner, name),
      queryFn: () => read(owner),
      retry: false
    }),
    trackerMutation: (owner: string) => ({
      ...original.trackerMutation(owner),
      mutationFn: save
    })
  };
});

const owner = 'owner-a';
const key = trackerQuery(owner, '').queryKey;
const store = useTrackerStore.getState;
const statuses = vi.fn();
let queryClient: QueryClient;
let sync: ReturnType<typeof connectTracker>;

function snapshot(revision: number, name: string, id = owner): TrackerSnapshot {
  return { revision, data: createEmptyPersonalTracker(id, name) };
}

beforeEach(() => {
  vi.resetAllMocks();
  drafts.clear();
  vi.stubGlobal('window', new EventTarget());
  useTrackerStore.setState(useTrackerStore.getInitialState(), true);
  queryClient = new QueryClient();
});

afterEach(() => {
  sync?.stop();
  queryClient.clear();
  vi.unstubAllGlobals();
});

it('loads the owner’s query and preserves edits made while a save is in flight', async () => {
  read.mockResolvedValue(snapshot(1, 'Supabase'));
  let finishSave!: (value: TrackerSnapshot) => void;
  const running = new Promise<TrackerSnapshot>((resolve) => {
    finishSave = resolve;
  });
  save
    .mockReturnValueOnce(running)
    .mockResolvedValueOnce(snapshot(3, 'Second edit'));
  const onOutcome = vi.fn();
  sync = connectTracker(queryClient, owner, '', statuses, onOutcome);
  await vi.waitFor(() =>
    expect(statuses).toHaveBeenLastCalledWith({
      status: 'saved',
      draftStored: false
    })
  );

  expect(store().user.name).toBe('Supabase');
  expect(
    queryClient.getQueryData(trackerQuery('owner-b', '').queryKey)
  ).toBeUndefined();
  expect(save).not.toHaveBeenCalled();
  expect(onOutcome).not.toHaveBeenCalled();

  store().updateUser({ name: 'First edit' });
  const firstSave = sync.retry();
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  store().updateUser({ name: 'Second edit' });
  finishSave(snapshot(2, 'First edit'));
  await firstSave;

  expect(store().user.name).toBe('Second edit');
  expect(onOutcome).not.toHaveBeenCalled();
  expect(latestDraft(owner)).toMatchObject({
    revision: 2,
    backup: { data: { user: { name: 'Second edit' } } }
  });
  expect(queryClient.getQueryData(key)).toMatchObject({
    revision: 2,
    data: { user: { name: 'First edit' } }
  });

  await sync.retry();
  expect(onOutcome).toHaveBeenCalledExactlyOnceWith('saved');
  expect(
    save.mock.calls.map(([write]) => [
      write.revision,
      write.backup.data.user.name
    ])
  ).toEqual([
    [1, 'First edit'],
    [2, 'Second edit']
  ]);
  expect(latestDraft(owner)).toBeUndefined();
  expect(queryClient.getQueryData(key)).toMatchObject({
    revision: 3,
    data: { user: { name: 'Second edit' } }
  });
});

it('keeps a conflicting draft until the newest Supabase snapshot loads successfully', async () => {
  read
    .mockResolvedValueOnce(snapshot(1, 'Old value'))
    .mockResolvedValueOnce(snapshot(2, 'New value'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(snapshot(2, 'New value'));
  save.mockRejectedValueOnce(new PersonalTrackerConflict());
  const onOutcome = vi.fn();
  sync = connectTracker(queryClient, owner, '', statuses, onOutcome);
  await vi.waitFor(() =>
    expect(statuses).toHaveBeenLastCalledWith({
      status: 'saved',
      draftStored: false
    })
  );

  store().updateUser({ name: 'Local draft' });
  await sync.retry();
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'conflict',
    draftStored: true
  });
  await sync.reload();
  expect(store().user.name).toBe('Local draft');
  expect(latestDraft(owner)).toMatchObject({ revision: 1 });
  expect(onOutcome).not.toHaveBeenCalled();

  await sync.reload();
  expect(store().user.name).toBe('New value');
  expect(latestDraft(owner)).toBeUndefined();
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'saved',
    draftStored: false
  });
  expect(save).toHaveBeenCalledTimes(1);
  expect(onOutcome).toHaveBeenCalledExactlyOnceWith('reloaded');
});

it('restores a failed save after closing the editor and confirms it after Supabase accepts the draft', async () => {
  read
    .mockResolvedValueOnce(snapshot(1, 'Saved profile'))
    .mockRejectedValueOnce(new Error('503'));
  save
    .mockRejectedValueOnce(new Error('503'))
    .mockResolvedValueOnce(snapshot(2, 'Recovered profile'));
  sync = connectTracker(queryClient, owner, '', statuses);
  await vi.waitFor(() =>
    expect(statuses).toHaveBeenLastCalledWith({
      status: 'saved',
      draftStored: false
    })
  );

  store().updateUser({ name: 'Recovered profile' });
  await sync.retry();
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'failed',
    draftStored: true
  });
  sync.stop();
  queryClient.clear();
  useTrackerStore.setState(useTrackerStore.getInitialState(), true);

  sync = connectTracker(queryClient, owner, '', statuses);
  await vi.waitFor(() => expect(store().user.name).toBe('Recovered profile'));
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'failed',
    draftStored: true
  });
  await sync.retry();
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'saved',
    draftStored: false
  });
  expect(latestDraft(owner)).toBeUndefined();
});

it('confirms a committed save after retrying a request whose response was lost', async () => {
  read
    .mockResolvedValueOnce(snapshot(1, 'Before'))
    .mockResolvedValueOnce(snapshot(2, 'Committed edit'));
  save
    .mockRejectedValueOnce(new Error('Connection interrupted'))
    .mockRejectedValueOnce(new PersonalTrackerConflict());
  sync = connectTracker(queryClient, owner, '', statuses);
  await vi.waitFor(() =>
    expect(statuses).toHaveBeenLastCalledWith({
      status: 'saved',
      draftStored: false
    })
  );

  store().updateUser({ name: 'Committed edit' });
  await sync.retry();
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'failed',
    draftStored: true
  });
  await sync.retry();
  expect(statuses).toHaveBeenLastCalledWith({
    status: 'saved',
    draftStored: false
  });
  expect(latestDraft(owner)).toBeUndefined();
  expect(save.mock.calls.map(([write]) => write.revision)).toEqual([1, 1]);
});
