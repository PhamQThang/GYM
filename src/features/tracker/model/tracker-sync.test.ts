import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createEmptyPersonalTracker, PersonalTrackerConflict } from '../api/personal-tracker';
import { trackerQuery, type TrackerSnapshot } from '../api/tracker-query';
import { connectTracker } from './tracker-sync';
import { readTrackerDraft } from './tracker-draft';
import { useTrackerStore } from './tracker-store';

const { read, save } = vi.hoisted(() => ({ read: vi.fn(), save: vi.fn() }));

vi.mock('../api/tracker-query', async importOriginal => {
  const original = await importOriginal<typeof import('../api/tracker-query')>();
  return {
    trackerQuery: (owner: string, name: string) => ({
      ...original.trackerQuery(owner, name),
      queryFn: () => read(owner),
      retry: false,
    }),
    trackerMutation: (owner: string) => ({
      ...original.trackerMutation(owner),
      mutationFn: save,
    }),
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
  const values = new Map<string, string>();
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('sessionStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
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
  const running = new Promise<TrackerSnapshot>(resolve => { finishSave = resolve; });
  save.mockReturnValueOnce(running).mockResolvedValueOnce(snapshot(3, 'Second edit'));
  sync = connectTracker(queryClient, owner, '', statuses);
  await vi.waitFor(() => expect(statuses).toHaveBeenLastCalledWith('saved'));

  expect(store().user.name).toBe('Supabase');
  expect(queryClient.getQueryData(trackerQuery('owner-b', '').queryKey)).toBeUndefined();
  expect(save).not.toHaveBeenCalled();

  store().updateUser({ name: 'First edit' });
  const firstSave = sync.retry();
  await vi.waitFor(() => expect(save).toHaveBeenCalledTimes(1));
  store().updateUser({ name: 'Second edit' });
  finishSave(snapshot(2, 'First edit'));
  await firstSave;

  expect(store().user.name).toBe('Second edit');
  expect(readTrackerDraft(owner)).toMatchObject({ revision: 2, backup: { data: { user: { name: 'Second edit' } } } });
  expect(queryClient.getQueryData(key)).toMatchObject({ revision: 2, data: { user: { name: 'First edit' } } });

  await sync.retry();
  expect(save.mock.calls.map(([write]) => [write.revision, write.backup.data.user.name]))
    .toEqual([[1, 'First edit'], [2, 'Second edit']]);
  expect(readTrackerDraft(owner)).toBeNull();
  expect(queryClient.getQueryData(key)).toMatchObject({ revision: 3, data: { user: { name: 'Second edit' } } });
});

it('keeps a conflicting draft until the newest Supabase snapshot loads successfully', async () => {
  read.mockResolvedValueOnce(snapshot(1, 'Old value'))
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValueOnce(snapshot(2, 'New value'));
  save.mockRejectedValueOnce(new PersonalTrackerConflict());
  sync = connectTracker(queryClient, owner, '', statuses);
  await vi.waitFor(() => expect(statuses).toHaveBeenLastCalledWith('saved'));

  store().updateUser({ name: 'Local draft' });
  await sync.retry();
  expect(statuses).toHaveBeenLastCalledWith('conflict');
  await sync.reload();
  expect(store().user.name).toBe('Local draft');
  expect(readTrackerDraft(owner)).toMatchObject({ revision: 1 });

  await sync.reload();
  expect(store().user.name).toBe('New value');
  expect(readTrackerDraft(owner)).toBeNull();
  expect(statuses).toHaveBeenLastCalledWith('saved');
  expect(save).toHaveBeenCalledTimes(1);
});
