export type EmbeddingRequest =
  | { type: 'init'; requestId: string }
  | { type: 'embed'; requestId: string; texts: string[] }

export type EmbeddingReply =
  | { type: 'progress'; requestId: string; message: string }
  | { type: 'ready'; requestId: string }
  | { type: 'embedded'; requestId: string; vectors: Float32Array[] }
  | { type: 'error'; requestId: string; message: string }

export const EMBEDDING_MODEL = 'Xenova/all-MiniLM-L6-v2'
export const EMBEDDING_DIMENSION = 384
export const EMBEDDING_ASSET_VERSION = 'minilm-v1'
export const EMBEDDING_MAX_BATCH = 64

// The model files are not part of the repository; run `npm run nlp:assets`.
export function embeddingAssetRoot(baseUrl: string, origin: string): URL {
  return new URL(`${baseUrl}nlp/${EMBEDDING_ASSET_VERSION}/`, origin)
}

export function embeddingModelFileUrl(root: URL, file: string): URL {
  return new URL(`models/${EMBEDDING_MODEL}/${file}`, root)
}
