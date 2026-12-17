import type { AdaptedGridState } from '../../api/adapters/record'

export interface FormDraft {
  key: string
  userId: string
  hdrId: number
  recordId: number | null
  schemaVersion: string
  header: Record<string, unknown>
  grids: Record<string, AdaptedGridState>
  savedAt: number
}

const DB_NAME = 'graylite-drafts'
const DB_VERSION = 1
const STORE_NAME = 'drafts'

const memoryFallback = new Map<string, FormDraft>()

export function makeDraftKey(userId: string, hdrId: number, recordId: number | null): string {
  return `${userId}:${hdrId}:${recordId ?? 'new'}`
}

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined' && indexedDB !== null
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'key' })
        store.createIndex('byUserId', 'userId', { unique: false })
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error ?? new Error('Failed to open drafts IndexedDB'))
  })
}

function clonePlain<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T
}

export async function saveDraft(
  draft: Omit<FormDraft, 'key' | 'savedAt'>
): Promise<FormDraft> {
  const fullDraft: FormDraft = {
    ...clonePlain(draft),
    key: makeDraftKey(draft.userId, draft.hdrId, draft.recordId),
    savedAt: Date.now(),
  }

  if (!hasIndexedDb()) {
    memoryFallback.set(fullDraft.key, fullDraft)
    return fullDraft
  }

  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(fullDraft)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to save draft'))
    })
    db.close()
  } catch {
    memoryFallback.set(fullDraft.key, fullDraft)
  }

  return fullDraft
}

export async function loadDraft(
  userId: string,
  hdrId: number,
  recordId: number | null
): Promise<FormDraft | null> {
  const key = makeDraftKey(userId, hdrId, recordId)

  if (!hasIndexedDb()) {
    const found = memoryFallback.get(key)
    return found ? clonePlain(found) : null
  }

  try {
    const db = await openDb()
    const result = await new Promise<FormDraft | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(key)
      req.onsuccess = () => resolve((req.result as FormDraft | undefined) ?? null)
      req.onerror = () => reject(req.error ?? new Error('Failed to read draft'))
    })
    db.close()
    return result
  } catch {
    const found = memoryFallback.get(key)
    return found ? clonePlain(found) : null
  }
}

export async function deleteDraft(
  userId: string,
  hdrId: number,
  recordId: number | null
): Promise<void> {
  const key = makeDraftKey(userId, hdrId, recordId)
  memoryFallback.delete(key)

  if (!hasIndexedDb()) return

  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to delete draft'))
    })
    db.close()
  } catch {
    // fallback already cleared
  }
}

export async function clearUserDrafts(userId: string): Promise<void> {
  for (const [k, d] of memoryFallback.entries()) {
    if (d.userId === userId) memoryFallback.delete(k)
  }

  if (!hasIndexedDb()) return

  try {
    const db = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      const store = tx.objectStore(STORE_NAME)
      const index = store.index('byUserId')
      const req = index.openCursor(IDBKeyRange.only(userId))
      req.onsuccess = () => {
        const cursor = req.result
        if (cursor) {
          cursor.delete()
          cursor.continue()
        }
      }
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error ?? new Error('Failed to clear user drafts'))
    })
    db.close()
  } catch {
    // ignore
  }
}

export function resetMemoryDraftsForTests(): void {
  memoryFallback.clear()
}
