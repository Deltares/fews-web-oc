import { describe, expect, it } from 'vite-plus/test'
import en from '@/locales/en.json'
import de from '@/locales/de.json'

const sources = import.meta.glob<string>('/src/locales/*.json', {
  query: '?raw',
  import: 'default',
  eager: true,
})

function flatten(messages: object, prefix = ''): [string, string][] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? flatten(value, `${prefix}${key}.`)
      : [[`${prefix}${key}`, String(value)] as [string, string]],
  )
}

const english = new Map(flatten(en))
const german = new Map(flatten(de))

/** The names of the parameters, each once: a plural repeats them */
function parametersOf(message: string | undefined): string[] {
  const names = [...(message ?? '').matchAll(/\{(\w+)\}/g)].map(([, n]) => n)
  return [...new Set(names)].sort()
}

describe('translations', () => {
  it('has the same keys in English and German', () => {
    const missing = {
      german: [...english.keys()].filter((key) => !german.has(key)),
      english: [...german.keys()].filter((key) => !english.has(key)),
    }
    expect(missing).toEqual({ german: [], english: [] })
  })

  it('has the same parameters in English and German', () => {
    const different = [...english].filter(
      ([key, message]) =>
        parametersOf(message).join() !== parametersOf(german.get(key)).join(),
    )
    expect(different).toEqual([])
  })

  // Reading JSON keeps the last of two equal keys and says nothing
  it.each(Object.keys(sources))('has no key twice in %s', (path) => {
    const messages = JSON.parse(sources[path])
    expect(sources[path].trim()).toBe(JSON.stringify(messages, null, 2))
  })
})
