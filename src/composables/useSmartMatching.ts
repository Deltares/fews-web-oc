import { computed, onUnmounted, ref } from 'vue'
import {
  embeddingAssetRoot,
  embeddingModelFileUrl,
  type EmbeddingReply,
  type EmbeddingRequest,
} from '@/lib/download/embeddingProtocol'
import { bestSemanticMatches, splitPhrases } from '@/lib/download/smartQuery'
import {
  loadCachedVectors,
  saveCachedVectors,
} from '@/lib/download/embeddingCache'

export interface SemanticEntry {
  id: string
  text: string
}

type WithoutId<T> = T extends unknown ? Omit<T, 'requestId'> : never

const SIMILARITY_THRESHOLD = 0.5
// Attribute values are short codes or names that the model relates loosely, e.g. one state to another.
const ATTRIBUTE_SIMILARITY_THRESHOLD = 0.7

/**
 * Local sentence-embedding model in a Web Worker. It indexes named groups of
 * entries once and then matches the phrases of a query to them by meaning.
 */
export function useSmartMatching() {
  const ready = ref(false)
  const busy = ref(false)
  const status = ref('')
  const error = ref('')
  const state = computed(() =>
    ready.value ? 'on' : busy.value ? 'loading' : 'off',
  )

  let worker: Worker | undefined
  let sequence = 0
  let generation = 0
  let pending:
    | {
        id: string
        resolve: (reply: EmbeddingReply) => void
        reject: (error: Error) => void
      }
    | undefined
  const index = new Map<string, { ids: string[]; vectors: Float32Array[] }>()

  function call(request: WithoutId<EmbeddingRequest>): Promise<EmbeddingReply> {
    if (!worker) return Promise.reject(new Error('Smart matching is off'))
    const full = {
      ...request,
      requestId: String(++sequence),
    } as EmbeddingRequest
    return new Promise((resolve, reject) => {
      pending = { id: full.requestId, resolve, reject }
      worker?.postMessage(full)
    })
  }

  function handleMessage(event: MessageEvent<EmbeddingReply>) {
    const reply = event.data
    if (!pending || reply.requestId !== pending.id) return
    if (reply.type === 'progress') {
      status.value = reply.message
    } else if (reply.type === 'error') {
      pending.reject(new Error(reply.message))
      pending = undefined
    } else {
      pending.resolve(reply)
      pending = undefined
    }
  }

  async function embed(texts: string[]): Promise<Float32Array[]> {
    const reply = await call({ type: 'embed', texts })
    if (reply.type !== 'embedded') throw new Error('Unexpected model reply')
    return reply.vectors
  }

  async function assertAssetsAvailable() {
    const root = embeddingAssetRoot(import.meta.env.BASE_URL, location.origin)
    const response = await fetch(embeddingModelFileUrl(root, 'config.json'))
    const isJson = response.headers.get('content-type')?.includes('json')
    if (!response.ok || !isJson) {
      throw new Error(
        'The language model is not installed. Run "npm run nlp:assets" and reload.',
      )
    }
  }

  function stop() {
    generation++
    pending?.reject(new Error('Smart matching stopped'))
    pending = undefined
    worker?.terminate()
    worker = undefined
    index.clear()
    ready.value = false
    busy.value = false
    status.value = ''
  }

  async function start(groups: Record<string, SemanticEntry[]>) {
    if (busy.value || ready.value) return
    const current = ++generation
    busy.value = true
    error.value = ''
    try {
      status.value = 'Checking model files...'
      await assertAssetsAvailable()
      worker = new Worker(
        new URL('@/lib/download/embedding.worker.ts', import.meta.url),
        { type: 'module' },
      )
      worker.onmessage = handleMessage
      worker.onerror = (event) => {
        pending?.reject(new Error(event.message || 'Model worker failed'))
        pending = undefined
      }
      await call({ type: 'init' })
      for (const [name, entries] of Object.entries(groups)) {
        const unique = [...new Set(entries.map((entry) => entry.text))]
        const vectors = await loadCachedVectors(unique)
        const missing = unique.filter((text) => !vectors.has(text))
        if (missing.length > 0) {
          status.value = `Indexing ${name}...`
          const embedded = await embed(missing)
          missing.forEach((text, i) => vectors.set(text, embedded[i]))
          void saveCachedVectors(missing, embedded)
        }
        index.set(name, {
          ids: entries.map((entry) => entry.id),
          vectors: entries.map((entry) => vectors.get(entry.text)!),
        })
      }
      if (current !== generation) return
      ready.value = true
      status.value = 'Smart matching is on'
    } catch (e) {
      if (current === generation) {
        const message = e instanceof Error ? e.message : String(e)
        stop()
        error.value = message
      }
    } finally {
      if (current === generation) busy.value = false
    }
  }

  /** Ids of the entries in a group that match a phrase of the query by meaning. */
  async function match(
    groupNames: string[],
    text: string,
  ): Promise<Record<string, string[]>> {
    const phrases = splitPhrases(text)
    const result: Record<string, string[]> = {}
    if (!ready.value || phrases.length === 0) return result
    const phraseVectors = await embed(phrases)
    for (const name of groupNames) {
      const group = index.get(name)
      if (!group) continue
      const ids = bestSemanticMatches(
        phraseVectors,
        group.vectors,
        name.startsWith('attribute:')
          ? ATTRIBUTE_SIMILARITY_THRESHOLD
          : SIMILARITY_THRESHOLD,
      ).map((i) => group.ids[i])
      result[name] = [...new Set(ids)]
    }
    return result
  }

  onUnmounted(stop)

  return { state, status, error, start, stop, match }
}
