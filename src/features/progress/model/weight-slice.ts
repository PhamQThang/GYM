import type { StateCreator } from 'zustand';
import { toLocalDateKey } from '../../tracker/model/analytics';
import { SEED_WEIGHT_LOGS } from '../../tracker/model/seed';
import type { TrackerEditorState } from '../../tracker/model/tracker-store';
import type { WeightLog } from '../../tracker/model/types';

export interface WeightState {
  weightLogs: WeightLog[];
  logWeight: (weight: number, dateKey?: string) => void;
}

export const createWeightSlice: StateCreator<
  TrackerEditorState,
  [],
  [],
  WeightState
> = (set) => ({
  weightLogs: SEED_WEIGHT_LOGS,

  logWeight: (weight, dateKey = toLocalDateKey(new Date())) =>
    set((state) => {
      const measured = new Date(dateKey + 'T00:00:00Z');
      if (
        !Number.isFinite(measured.getTime()) ||
        measured.toISOString().slice(0, 10) !== dateKey ||
        dateKey > toLocalDateKey(new Date())
      )
        return state;
      const newLogs = [...state.weightLogs];
      const existingIdx = newLogs.findIndex((wl) => wl.date === dateKey);

      if (existingIdx !== -1) {
        // Same-day deduplication: update existing
        const existingLog = newLogs[existingIdx];
        if (existingLog) {
          newLogs[existingIdx] = { ...existingLog, weight };
        }
      } else {
        const newLog: WeightLog = {
          id: crypto.randomUUID(),
          user_id: state.user.id,
          date: dateKey,
          weight: weight
        };
        newLogs.push(newLog);
      }

      // Always sort ascending by date
      newLogs.sort((a, b) => a.date.localeCompare(b.date));

      return {
        weightLogs: newLogs,
        user: { ...state.user, current_weight: newLogs.at(-1)!.weight }
      };
    })
});
