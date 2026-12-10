import { createClient } from '@supabase/supabase-js';
import { expect, it, vi } from 'vitest';
import type { Database } from '@/src/shared/api/database.types';
import { createBackupPayload } from '@/src/features/tracker/model/data-management';
import { EXERCISE_CATALOG } from '@/src/features/tracker/model/seed';
import {
  createEmptyPersonalTracker,
  openPersonalTracker,
  PersonalTrackerConflict,
  readPersonalTrackerBackup,
  savePersonalTracker
} from '@/src/features/tracker/api/personal-tracker';

const owner = '70000000-0000-4000-8000-000000000001';

function apiFor(responses: Response[]) {
  const fetch = vi.fn<typeof globalThis.fetch>();
  for (const response of responses) fetch.mockResolvedValueOnce(response);
  const api = createClient<Database>('http://127.0.0.1:54321', 'test-key', {
    auth: {
      autoRefreshToken: false,
      detectSessionInUrl: false,
      persistSession: false
    },
    global: { fetch }
  });
  return { api, fetch };
}

it('initializes a blank tracker with the catalog when the verified owner has no saved row', async () => {
  const { api, fetch } = apiFor([
    Response.json([]),
    Response.json({ revision: 1 })
  ]);
  const opened = await openPersonalTracker(
    api,
    owner,
    'Người thử',
    new AbortController().signal
  );
  expect(opened?.revision).toBe(1);
  const data = readPersonalTrackerBackup(opened?.payload, owner);
  expect(data.user).toMatchObject({
    id: owner,
    name: 'Người thử',
    current_weight: 0,
    target_weight: 0,
    target_calories: 0
  });
  expect(data).toMatchObject({
    programs: [],
    workoutDays: [],
    workoutExercises: [],
    workoutHistory: [],
    setHistory: [],
    activeSession: null,
    meals: [],
    mealItems: [],
    weightLogs: [],
    waterLogs: {}
  });
  expect(data.exercises).toHaveLength(EXERCISE_CATALOG.length);
  expect(
    data.mealTemplates.every((template) => template.user_id === owner)
  ).toBe(true);
  expect(String(fetch.mock.calls[0]?.[0])).toContain('owner_id=eq.' + owner);
  const inserted = fetch.mock.calls[1]?.[1];
  expect(inserted?.method).toBe('POST');
  const insertedBody = JSON.parse(String(inserted?.body)) as {
    payload: unknown;
  };
  expect(insertedBody).toMatchObject({
    owner_id: owner,
    payload: { schema_version: 3, catalog: 'compact', data: { exercises: [] } }
  });
  const { payload } = insertedBody;
  expect(readPersonalTrackerBackup(payload, owner)).toEqual(data);
  expect(new TextEncoder().encode(JSON.stringify(payload)).length).toBeLessThan(
    10_000
  );
});

it('opens an existing account without creating or overwriting data', async () => {
  const existing = createEmptyPersonalTracker(owner, 'Đã thiết lập');
  existing.user.current_weight = 74;
  existing.weightLogs = [
    { id: 'weight-1', user_id: owner, date: '2026-12-08', weight: 74 }
  ];
  const saved = { payload: createBackupPayload(existing), revision: 6 };
  const { api, fetch } = apiFor([Response.json([saved])]);
  await expect(
    openPersonalTracker(api, owner, 'Tên mới', new AbortController().signal)
  ).resolves.toEqual(saved);
  expect(readPersonalTrackerBackup(saved.payload, owner).weightLogs).toEqual(
    existing.weightLogs
  );
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('opens the winning row when two tabs initialize the same account concurrently', async () => {
  const saved = {
    payload: createBackupPayload(createEmptyPersonalTracker(owner, 'Tab khác')),
    revision: 1
  };
  const { api, fetch } = apiFor([
    Response.json([]),
    Response.json({ code: '23505', message: 'duplicate key' }, { status: 409 }),
    Response.json([saved])
  ]);
  await expect(
    openPersonalTracker(api, owner, 'Tab này', new AbortController().signal)
  ).resolves.toEqual(saved);
  expect(fetch.mock.calls.map(([, request]) => request?.method)).toEqual([
    'GET',
    'POST',
    'GET'
  ]);
});

it('creates and updates the same personal tracker with a scoped revision', async () => {
  const { api, fetch } = apiFor([
    Response.json([]),
    Response.json({ revision: 1 }),
    Response.json({ revision: 2 })
  ]);
  const { signal } = new AbortController();
  const opened = await openPersonalTracker(api, owner, 'Người tập', signal);
  const data = readPersonalTrackerBackup(opened?.payload, owner);
  data.user.current_weight = 72;
  await expect(
    savePersonalTracker(api, owner, createBackupPayload(data), 1, signal)
  ).resolves.toBe(2);
  expect(
    fetch.mock.calls.every(
      ([url]) =>
        new URL(String(url)).pathname === '/rest/v1/personal_tracker_states'
    )
  ).toBe(true);
  const updateUrl = new URL(String(fetch.mock.calls[2]?.[0]));
  expect(updateUrl.searchParams.get('owner_id')).toBe('eq.' + owner);
  expect(updateUrl.searchParams.get('revision')).toBe('eq.1');
  const updated = JSON.parse(String(fetch.mock.calls[2]?.[1]?.body)) as {
    payload: unknown;
  };
  expect(updated.payload).toMatchObject({
    schema_version: 3,
    catalog: 'compact',
    data: { exercises: [], user: { current_weight: 72 } }
  });
  expect(readPersonalTrackerBackup(updated.payload, owner)).toEqual(data);
});

it('does not overwrite a newer revision of the personal tracker', async () => {
  const { api, fetch } = apiFor([Response.json([])]);
  const payload = createBackupPayload(
    createEmptyPersonalTracker(owner, 'Người tập')
  );
  await expect(
    savePersonalTracker(api, owner, payload, 1)
  ).rejects.toBeInstanceOf(PersonalTrackerConflict);
  expect(fetch).toHaveBeenCalledTimes(1);
});
