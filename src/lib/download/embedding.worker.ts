/// <reference lib="webworker" />
import type { FeatureExtractionPipeline } from '@huggingface/transformers'
import {
  EMBEDDING_DIMENSION,
  EMBEDDING_MAX_BATCH,
  EMBEDDING_MODEL,
  embeddingAssetRoot,
  type EmbeddingReply,
  type EmbeddingRequest,
} from '@/lib/download/embeddingProtocol'

let extractor: FeatureExtractionPipeline | undefined
let queue: Promise<void> = Promise.resolve()

const send = (reply: EmbeddingReply) => self.postMessage(reply)

async function init(requestId: string) {
  if (extractor) return
  send({
    type: 'progress',
    requestId,
    status: { key: 'download.smartQuery.status.loading' },
  })
  const transformers = await import('@huggingface/transformers')
  const { env } = transformers
  const root = embeddingAssetRoot(
    import.meta.env.BASE_URL,
    self.location.origin,
  )
  env.allowRemoteModels = false
  env.allowLocalModels = true
  env.localModelPath = new URL('models/', root).pathname
  env.useBrowserCache = false
  env.useWasmCache = false
  const wasm = env.backends.onnx.wasm
  if (!wasm) throw new Error('The runtime has no WASM configuration.')
  wasm.numThreads = 1
  wasm.proxy = false
  wasm.wasmPaths = {
    mjs: new URL('runtime/ort-wasm-simd-threaded.jsep.mjs', root).href,
    wasm: new URL('runtime/ort-wasm-simd-threaded.jsep.wasm', root).href,
  }
  const options = {
    device: 'wasm' as const,
    dtype: 'q8' as const,
    local_files_only: true,
    progress_callback: (progress: {
      status: string
      file?: string
      progress?: number
    }) => {
      if (progress.status === 'progress') {
        send({
          type: 'progress',
          requestId,
          status: {
            key: 'download.smartQuery.status.loadingFile',
            params: {
              file: progress.file ?? '',
              percent: Math.round(progress.progress ?? 0),
            },
          },
        })
      }
    },
  }
  // pipeline() skips tokenizer metadata for local HTTP URLs, so build it explicitly.
  const tokenizer = await transformers.AutoTokenizer.from_pretrained(
    EMBEDDING_MODEL,
    options,
  )
  const model = await transformers.AutoModel.from_pretrained(
    EMBEDDING_MODEL,
    options,
  )
  extractor = new transformers.FeatureExtractionPipeline({
    task: 'feature-extraction',
    tokenizer,
    model,
  })
}

async function embed(requestId: string, texts: string[]) {
  if (!extractor) throw new Error('Initialize the model before embedding.')
  const vectors: Float32Array[] = []
  for (let i = 0; i < texts.length; i += EMBEDDING_MAX_BATCH) {
    const batch = texts.slice(i, i + EMBEDDING_MAX_BATCH)
    const output = await extractor(batch, { pooling: 'mean', normalize: true })
    const dimension = output.dims[1]
    if (dimension !== EMBEDDING_DIMENSION) {
      throw new Error(`Unexpected embedding dimension: ${dimension}`)
    }
    const data = output.data as ArrayLike<number>
    batch.forEach((_, index) =>
      vectors.push(
        Float32Array.from({ length: dimension }, (_value, offset) =>
          Number(data[index * dimension + offset]),
        ),
      ),
    )
    output.dispose()
    send({
      type: 'progress',
      requestId,
      status: {
        key: 'download.smartQuery.status.indexingProgress',
        params: {
          done: Math.min(i + batch.length, texts.length),
          total: texts.length,
        },
      },
    })
  }
  send({ type: 'embedded', requestId, vectors })
}

self.onmessage = (event: MessageEvent<EmbeddingRequest>) => {
  const request = event.data
  queue = queue.then(async () => {
    try {
      if (request.type === 'init') {
        await init(request.requestId)
        send({ type: 'ready', requestId: request.requestId })
      } else {
        await embed(request.requestId, request.texts)
      }
    } catch (error) {
      send({
        type: 'error',
        requestId: request.requestId,
        message: error instanceof Error ? error.message : 'Unknown model error',
      })
    }
  })
}
