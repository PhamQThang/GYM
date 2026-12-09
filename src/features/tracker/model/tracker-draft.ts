import { readPersonalTrackerBackup, type PersonalTrackerBackup } from '../api/personal-tracker';
import { createBackupPayload } from './data-management';

type TrackerDraft = { revision: number; backup: PersonalTrackerBackup };

function draftKey(owner: string) {
  return `pulse-personal-cloud:${owner}`;
}

export function readTrackerDraft(owner: string): TrackerDraft | null {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey(owner)) ?? 'null') as TrackerDraft | null;
    if (!value || !Number.isSafeInteger(value.revision) || value.revision <= 0) return null;
    return { revision: value.revision, backup: createBackupPayload(readPersonalTrackerBackup(value.backup, owner)) };
  } catch {
    return null;
  }
}

export function writeTrackerDraft(owner: string, draft: TrackerDraft | null) {
  try {
    if (draft) sessionStorage.setItem(draftKey(owner), JSON.stringify(draft));
    else sessionStorage.removeItem(draftKey(owner));
  } catch {
    // The open editor still holds the changes when session storage is unavailable.
  }
}
