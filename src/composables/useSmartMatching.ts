import { computed, onUnmounted, ref } from 'vue'
import {
  embeddingAssetRoot,
  embeddingModelFileUrl,
  type EmbeddingReply,
  type EmbeddingRequest,
  type StatusText,
} from '@/lib/download/embeddingProtocol'
import { bestSemanticMatches, splitPhrases } from '@/lib/download/smartQuery'
import {
  loadCachedVectors,
  saveCachedVectors,
} from '@/lib/download/embeddingCache'
import { i18n } from '@/plugins/i18n'

export interface SemanticEntry {
  id: string
  text: string
}

type WithoutId<T> = T extends unknown ? Omit<T, 'requestId'> : never

interface PendingCall {
  resolve: (reply: EmbeddingReply) => void
  reject: (error: Error) => void
}

const SIMILARITY_THRESHOLD = 0.5
// Attribute values are short codes or names that the model relates loosely, e.g. one state to another.
const ATTRIBUTE_SIMILARITY_THRESHOLD = 0.7

// The model is shared by all users of the composable, so it is loaded once
// and stays enabled when navigating between data download pages.
const enabled = ref(false)
const modelReady = ref(false)
const modelLoading = ref(false)
type Message = StatusText | { text: string }
// Kept as keys, so that they follow the language
const statusMessage = ref<Message>()
const errorMessage = ref<Message>()

const GROUP_NAMES = new Set(['parameters', 'locations'])

function toText(message: Message | undefined): string {
  if (!message) return ''
  if ('text' in message) return message.text
  const { key, params = {} } = message
  const name = String(params.name)
  return i18n.global.t(key, {
    ...params,
    ...(GROUP_NAMES.has(name) && {
      name: i18n.global.t(`download.smartQuery.groups.${name}`),
    }),
  })
}

const status = computed(() => toText(statusMessage.value))
const error = computed(() => toText(errorMessage.value))

const statusKey = (key: string) => `download.smartQuery.status.${key}`

/** An error whose text is one of ours */
class SmartMatchingError extends Error {
  constructor(readonly key: string) {
    super(i18n.global.t(key))
  }
}

const toMessage = (e: unknown): Message =>
  e instanceof SmartMatchingError
    ? { key: e.key }
    : { text: e instanceof Error ? e.message : String(e) }
let worker: Worker | undefined
let sequence = 0
let modelGeneration = 0
const pending = new Map<string, PendingCall>()

function call(request: WithoutId<EmbeddingRequest>): Promise<EmbeddingReply> {
  if (!worker) return Promise.reject(new Error('Smart matching is off'))
  const full = { ...request, requestId: String(++sequence) } as EmbeddingRequest
  return new Promise((resolve, reject) => {
    pending.set(full.requestId, { resolve, reject })
    worker?.postMessage(full)
  })
}

function failPending(reason: Error) {
  pending.forEach((entry) => entry.reject(reason))
  pending.clear()
}

function handleMessage(event: MessageEvent<EmbeddingReply>) {
  const reply = event.data
  if (reply.type === 'progress') {
    statusMessage.value = reply.status
    return
  }
  const entry = pending.get(reply.requestId)
  if (!entry) return
  pending.delete(reply.requestId)
  if (reply.type === 'error') entry.reject(new Error(reply.message))
  else entry.resolve(reply)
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
    throw new SmartMatchingError(statusKey('notInstalled'))
  }
}

function stopModel() {
  modelGeneration++
  failPending(new Error('Smart matching stopped'))
  worker?.terminate()
  worker = undefined
  enabled.value = false
  modelReady.value = false
  modelLoading.value = false
  statusMessage.value = undefined
}

let modelLoad: Promise<void> | undefined

function loadModel(): Promise<void> {
  if (modelReady.value) return Promise.resolve()
  modelLoad ??= (async () => {
    const current = modelGeneration
    modelLoading.value = true
    try {
      statusMessage.value = { key: statusKey('checking') }
      await assertAssetsAvailable()
      worker = new Worker(
        new URL('@/lib/download/embedding.worker.ts', import.meta.url),
        { type: 'module' },
      )
      worker.onmessage = handleMessage
      worker.onerror = (event) =>
        failPending(
          event.message
            ? new Error(event.message)
            : new SmartMatchingError(statusKey('workerFailed')),
        )
      await call({ type: 'init' })
      if (current === modelGeneration) modelReady.value = true
    } catch (e) {
      if (current === modelGeneration) {
        stopModel()
        errorMessage.value = toMessage(e)
      }
      throw e
    } finally {
      if (current === modelGeneration) modelLoading.value = false
      modelLoad = undefined
    }
  })()
  return modelLoad
}

/**
 * Local sentence-embedding model in a Web Worker. Whether it is enabled and
 * the loaded model are global; each user indexes its own groups of entries
 * (cheap after the first time because vectors are cached per text) and then
 * matches the phrases of a query to them by meaning.
 */
export function useSmartMatching() {
  const indexing = ref(false)
  const indexed = ref(false)
  const index = new Map<string, { ids: string[]; vectors: Float32Array[] }>()
  let indexGeneration = 0

  const state = computed(() => {
    if (!enabled.value) return 'off'
    return modelReady.value && indexed.value && !indexing.value
      ? 'on'
      : 'loading'
  })

  /** Enables the model (if needed) and indexes the groups for this user. */
  async function start(groups: Record<string, SemanticEntry[]>) {
    if (indexing.value) return
    const current = ++indexGeneration
    enabled.value = true
    indexing.value = true
    indexed.value = false
    errorMessage.value = undefined
    try {
      await loadModel()
      for (const [name, entries] of Object.entries(groups)) {
        const unique = [...new Set(entries.map((entry) => entry.text))]
        const vectors = await loadCachedVectors(unique)
        const missing = unique.filter((text) => !vectors.has(text))
        if (missing.length > 0) {
          statusMessage.value = {
            key: statusKey('indexing'),
            params: { name },
          }
          const embedded = await embed(missing)
          missing.forEach((text, i) => vectors.set(text, embedded[i]))
          void saveCachedVectors(missing, embedded)
        }
        if (current !== indexGeneration) return
        index.set(name, {
          ids: entries.map((entry) => entry.id),
          vectors: entries.map((entry) => vectors.get(entry.text)!),
        })
      }
      indexed.value = true
      statusMessage.value = { key: statusKey('ready') }
    } catch (e) {
      if (current === indexGeneration && enabled.value) {
        errorMessage.value = toMessage(e)
        stopModel()
      }
    } finally {
      if (current === indexGeneration) indexing.value = false
    }
  }

  /** Turns the model off everywhere. */
  function stop() {
    indexGeneration++
    index.clear()
    indexed.value = false
    indexing.value = false
    stopModel()
  }

  /** Ids of the entries in a group that match a phrase of the query by meaning. */
  async function match(
    groupNames: string[],
    text: string,
  ): Promise<Record<string, string[]>> {
    const phrases = splitPhrases(text)
    const result: Record<string, string[]> = {}
    if (state.value !== 'on' || phrases.length === 0) return result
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

  // Leaving the page drops its index but keeps the shared model loaded.
  onUnmounted(() => {
    indexGeneration++
    index.clear()
  })

  return {
    state,
    enabled,
    status,
    error,
    modelLoading: computed(() => modelLoading.value),
    start,
    stop,
    match,
  }
}
