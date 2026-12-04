import {
  EMBEDDING_ASSET_VERSION,
  EMBEDDING_DIMENSION,
} from '@/lib/download/embeddingProtocol'

const DB_NAME = 'fews-web-oc-embeddings'
const STORE = 'groups'

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE)
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function request<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

// FNV-1a; only needs to detect that the indexed texts changed.
function hashTexts(texts: string[]): string {
  let hash = 0x811c9dc5
  for (const char of texts.join('\u0000')) {
    hash ^= char.codePointAt(0)!
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return `${texts.length}:${hash.toString(16)}`
}

function cacheKey(group: string, texts: string[]): string {
  return `${EMBEDDING_ASSET_VERSION}|${group}|${hashTexts(texts)}`
}

/** Cached vectors for the texts of a group, or undefined when absent or stale. */
export async function loadCachedVectors(
  group: string,
  texts: string[],
): Promise<Float32Array[] | undefined> {
  try {
    const db = await openDb()
    const stored = await request<Float32Array | undefined>(
      db.transaction(STORE).objectStore(STORE).get(cacheKey(group, texts)),
    )
    db.close()
    if (!stored || stored.length !== texts.length * EMBEDDING_DIMENSION) {
      return undefined
    }
    return texts.map((_, i) =>
      stored.subarray(i * EMBEDDING_DIMENSION, (i + 1) * EMBEDDING_DIMENSION),
    )
  } catch {
    return undefined
  }
}

/** Stores the vectors of a group, replacing older versions of the same group. */
export async function saveCachedVectors(
  group: string,
  texts: string[],
  vectors: Float32Array[],
): Promise<void> {
  try {
    const flat = new Float32Array(texts.length * EMBEDDING_DIMENSION)
    vectors.forEach((vector, i) => flat.set(vector, i * EMBEDDING_DIMENSION))
    const db = await openDb()
    const store = db.transaction(STORE, 'readwrite').objectStore(STORE)
    const prefix = `${EMBEDDING_ASSET_VERSION}|${group}|`
    const keys = await request(store.getAllKeys())
    for (const key of keys) {
      if (typeof key === 'string' && key.startsWith(prefix)) store.delete(key)
    }
    store.put(flat, cacheKey(group, texts))
    db.close()
  } catch {
    // Caching is an optimisation only.
  }
}
