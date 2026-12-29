import { describe, expect, it } from 'vite-plus/test'
import en from '@/locales/en.json'
import de from '@/locales/de.json'
import {
  getShortcutDefinition,
  isSingleKeyShortcut,
  shortcutAlternatives,
  shortcutDescriptionKey,
  shortcutGroupKey,
  shortcutGroups,
} from '@/lib/shortcuts/definitions'

function lookup(messages: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) => (node as Record<string, unknown> | undefined)?.[part],
      messages,
    )
}

describe('shortcut definitions', () => {
  it('do not use the same keys twice in a group', () => {
    for (const { group, ids } of shortcutGroups()) {
      const seen = new Map<string, string>()
      for (const id of ids) {
        for (const keys of shortcutAlternatives(
          getShortcutDefinition(id).keys,
        )) {
          expect(seen.get(keys), `${keys} in ${group}`).toBeUndefined()
          seen.set(keys, id)
        }
      }
    }
  })

  it('give each single key of the page one thing to do', () => {
    const ids = shortcutGroups().flatMap(({ ids }) => ids)
    const keys = ids
      .map(getShortcutDefinition)
      .filter((definition) => isSingleKeyShortcut(definition.keys))
      .flatMap((definition) => shortcutAlternatives(definition.keys))
    expect(keys).toEqual([...new Set(keys)])
    for (const key of ['j', 'k', 'l', 'n']) expect(keys).toContain(key)
  })

  for (const [language, messages] of Object.entries({ en, de })) {
    it(`have ${language} translations`, () => {
      for (const { group, ids } of shortcutGroups()) {
        expect(typeof lookup(messages, shortcutGroupKey(group))).toBe('string')
        for (const id of ids) {
          expect(typeof lookup(messages, shortcutDescriptionKey(id)), id).toBe(
            'string',
          )
          const withKey = getShortcutDefinition(id).with
          if (withKey) expect(typeof lookup(messages, withKey)).toBe('string')
        }
      }
    })
  }
})

describe('isSingleKeyShortcut', () => {
  it('is true for a character key, also with Shift', () => {
    expect(isSingleKeyShortcut('?')).toBe(true)
    expect(isSingleKeyShortcut('e')).toBe(true)
    expect(isSingleKeyShortcut('shift+a')).toBe(true)
    expect(isSingleKeyShortcut('mod+k e')).toBe(true)
  })

  it('is false for keys that are not characters', () => {
    expect(isSingleKeyShortcut('escape')).toBe(false)
    expect(isSingleKeyShortcut('shift+up')).toBe(false)
  })

  it('is false with Command, Control or Option', () => {
    expect(isSingleKeyShortcut('mod+k')).toBe(false)
    expect(isSingleKeyShortcut('ctrl+shift+z alt+y')).toBe(false)
  })
})
