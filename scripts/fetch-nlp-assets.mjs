// Downloads the smart query language model into public/nlp (git-ignored).
// The model weights are intentionally not committed to the repository.
import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const model = 'Xenova/all-MiniLM-L6-v2'
const revision = '751bff37182d3f1213fa05d7196b954e230abad9'
const assetVersion = 'minilm-v1' // keep in sync with src/lib/download/embeddingProtocol.ts
const target = join(root, 'public', 'nlp', assetVersion)

const modelFiles = {
  'config.json':
    '7135149f7cffa1a573466c6e4d8423ed73b62fd2332c575bf738a0d033f70df7',
  'tokenizer.json':
    'da0e79933b9ed51798a3ae27893d3c5fa4a201126cef75586296df9b4d2c62a0',
  'tokenizer_config.json':
    '9261e7d79b44c8195c1cada2b453e55b00aeb81e907a6664974b4d7776172ab3',
  'special_tokens_map.json':
    'b6d346be366a7d1d48332dbc9fdf3bf8960b5d879522b7799ddba59e76237ee3',
  'vocab.txt':
    '07eced375cec144d27c900241f3e339478dec958f92fddbc551f295c992038a3',
  'onnx/model_quantized.onnx':
    'afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1',
}
const runtimeFiles = [
  'ort-wasm-simd-threaded.jsep.mjs',
  'ort-wasm-simd-threaded.jsep.wasm',
]

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex')
const exists = (path) =>
  stat(path).then(
    () => true,
    () => false,
  )

for (const [file, expected] of Object.entries(modelFiles)) {
  const destination = join(target, 'models', model, file)
  let bytes = (await exists(destination)) ? await readFile(destination) : null
  if (!bytes) {
    console.log(`Downloading ${file}`)
    const url = `https://huggingface.co/${model}/resolve/${revision}/${file}`
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    bytes = Buffer.from(await response.arrayBuffer())
  }
  if (sha256(bytes) !== expected) {
    throw new Error(
      `Integrity mismatch: ${file}. Remove the file from ${target} and retry.`,
    )
  }
  await mkdir(dirname(destination), { recursive: true })
  await writeFile(destination, bytes)
}

for (const file of runtimeFiles) {
  const source = join(root, 'node_modules', 'onnxruntime-web', 'dist', file)
  const destination = join(target, 'runtime', file)
  await mkdir(dirname(destination), { recursive: true })
  await copyFile(source, destination)
}

console.log(`Smart query model assets are ready in ${target}`)
