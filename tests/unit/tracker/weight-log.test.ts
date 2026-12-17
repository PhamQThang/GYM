import { it, expect, vi, afterEach } from 'vitest';
import { useTrackerStore } from '@/src/features/tracker/model/tracker-store';

afterEach(() => {
  vi.useRealTimers();
  useTrackerStore.setState(useTrackerStore.getInitialState(), true);
});

it('defaults to today in Vietnam and keeps the latest measurement when backfilling or editing', () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-08T18:00:00Z'));
  useTrackerStore.setState({ weightLogs: [] });
  const state = useTrackerStore.getState;
  const { logWeight } = state();
  logWeight(77);
  expect(state().weightLogs[0]?.date).toBe('2026-12-09');
  logWeight(78, '2026-12-07');
  const id = state().weightLogs[0]!.id;
  logWeight(79, '2026-12-07');
  expect(state().weightLogs).toMatchObject([
    { id, date: '2026-12-07', weight: 79 },
    { date: '2026-12-09', weight: 77 }
  ]);
  expect(state().user.current_weight).toBe(77);
  logWeight(76, '2026-12-09');
  expect(state().user.current_weight).toBe(76);
  const saved = state();
  for (const date of ['2026-12-10', '2026-02-30', 'invalid', ''])
    logWeight(88, date);
  expect(state()).toBe(saved);
});
