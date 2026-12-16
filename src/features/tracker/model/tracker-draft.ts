import {
  readPersonalTrackerBackup,
  type PersonalTrackerBackup
} from '../api/personal-tracker';
import { createBackupPayload } from './data-management';

export type TrackerDraft = {
  id: string;
  owner: string;
  changeId: string;
  updatedAt: number;
  revision: number;
  backup: PersonalTrackerBackup;
  legacySession?: true;
};

const storeName = 'drafts';
let database: Promise<IDBDatabase> | undefined;

function openDrafts() {
  database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('pulse-tracker-drafts', 1);
    request.onupgradeneeded = () => {
      request.result
        .createObjectStore(storeName, { keyPath: 'id' })
        .createIndex('owner', 'owner');
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        database = undefined;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  }).catch((error) => {
    database = undefined;
    throw error;
  });
  return database;
}

function decode(draft: TrackerDraft) {
  if (!Number.isSafeInteger(draft.revision) || draft.revision < 1) return null;
  try {
    return {
      ...draft,
      backup: createBackupPayload(
        readPersonalTrackerBackup(draft.backup, draft.owner)
      )
    };
  } catch {
    return null;
  }
}

function legacyKey(owner: string) {
  return `pulse-personal-cloud:${owner}`;
}

export async function readTrackerDraft(
  owner: string
): Promise<{ draft: TrackerDraft; durable: boolean } | null> {
  try {
    const db = await openDrafts();
    const records = await new Promise<TrackerDraft[]>((resolve, reject) => {
      const request = db
        .transaction(storeName)
        .objectStore(storeName)
        .index('owner')
        .getAll(owner);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    for (const record of records.sort((a, b) => b.updatedAt - a.updatedAt)) {
      const draft = decode(record);
      if (draft) return { draft, durable: true };
    }
  } catch {
    // An older tab may still have a draft in session storage.
  }

  try {
    const legacy = JSON.parse(
      sessionStorage.getItem(legacyKey(owner)) ?? 'null'
    ) as Pick<TrackerDraft, 'revision' | 'backup'> | null;
    if (!legacy) return null;
    const draft = decode({
      ...legacy,
      owner,
      id: crypto.randomUUID(),
      updatedAt: Date.now(),
      changeId: crypto.randomUUID()
    });
    if (!draft) return null;
    const durable = await writeTrackerDraft(draft);
    if (durable) await clearTrackerDraft({ ...draft, legacySession: true });
    return {
      draft: durable ? draft : { ...draft, legacySession: true },
      durable
    };
  } catch {
    return null;
  }
}

async function updateDrafts(update: (store: IDBObjectStore) => void) {
  try {
    const db = await openDrafts();
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error);
      update(transaction.objectStore(storeName));
    });
    return true;
  } catch {
    return false;
  }
}

export function writeTrackerDraft(draft: TrackerDraft) {
  return updateDrafts((store) => {
    store.put(draft);
  });
}

export async function clearTrackerDraft(draft: TrackerDraft) {
  if (draft.legacySession) {
    try {
      sessionStorage.removeItem(legacyKey(draft.owner));
    } catch {
      /* Browser storage is unavailable. */
    }
    return;
  }
  await updateDrafts((store) => {
    const request = store.get(draft.id);
    request.onsuccess = () => {
      const current = request.result as TrackerDraft | undefined;
      if (current?.owner === draft.owner && current.changeId === draft.changeId)
        store.delete(draft.id);
    };
  });
}
