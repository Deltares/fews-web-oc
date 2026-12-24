import { EMBEDDING_ASSET_VERSION } from '@/lib/download/embeddingProtocol'

const DB_NAME = 'fews-web-oc-embedding-texts'
const STORE = 'vectors'

function toError(error: DOMException | null): Error {
  return new Error('Embedding cache request failed', { cause: error })
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(toError(request.error))
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(toError(tx.error))
    tx.onabort = () => reject(toError(tx.error))
  })
}

// Keyed per text, so topology nodes that share locations also share vectors.
function key(text: string): string {
  return `${EMBEDDING_ASSET_VERSION}|${text}`
}

/** Cached vectors for the given texts; texts that are not cached are absent. */
export async function loadCachedVectors(
  texts: string[],
): Promise<Map<string, Float32Array>> {
  const found = new Map<string, Float32Array>()
  try {
    const db = await openDb()
    const tx = db.transaction(STORE)
    const store = tx.objectStore(STORE)
    for (const text of texts) {
      const request = store.get(key(text))
      request.onsuccess = () => {
        if (request.result instanceof Float32Array) {
          found.set(text, request.result)
        }
      }
    }
    await done(tx)
    db.close()
  } catch {
    // Caching is an optimisation only.
  }
  return found
}

export async function saveCachedVectors(
  texts: string[],
  vectors: Float32Array[],
): Promise<void> {
  try {
    const db = await openDb()
    const tx = db.transaction(STORE, 'readwrite')
    const store = tx.objectStore(STORE)
    texts.forEach((text, i) => store.put(vectors[i].slice(), key(text)))
    await done(tx)
    db.close()
  } catch {
    // Caching is an optimisation only.
  }
}
