/**
 * All keyboard shortcuts of the app, grouped as the keyboard shortcuts dialog
 * shows them. A shortcut's id is `group.name`, like `global.search`; its
 * description is the i18n key `shortcuts.<id>` and its group title
 * `shortcuts.groups.<group>`.
 *
 * Keys use the ui-sdk syntax: `mod` is Command on Apple platforms and Control
 * elsewhere, and alternatives are separated by a space, like `"up down"`.
 */
export interface ShortcutDefinition {
  keys: string
  /**
   * `registry`: registered with `useDefinedShortcut`, which runs it.
   * `component`: a component handles the keys itself, while it has focus or
   * is open. Listed in the dialog only; keep it in step with the component.
   */
  handledBy: 'registry' | 'component'
  /** i18n key of what goes with the keys, like "click", for a held key */
  with?: string
}

export const shortcutDefinitions = {
  global: {
    search: { keys: 'mod+k', handledBy: 'registry' },
    showShortcuts: { keys: '?', handledBy: 'registry' },
  },
  // The buttons of the time slider, see `useTimeSliderShortcuts`
  time: {
    previous: { keys: 'j', handledBy: 'registry' },
    next: { keys: 'l', handledBy: 'registry' },
    playPause: { keys: 'k', handledBy: 'registry' },
    followNow: { keys: 'n', handledBy: 'registry' },
  },
  spatialDisplay: {
    aggregation: { keys: 'a', handledBy: 'registry' },
    ensemble: { keys: 'e', handledBy: 'registry' },
    keptPicture: { keys: 'b', handledBy: 'registry' },
    focusMap: { keys: 'escape', handledBy: 'registry' },
  },
  search: {
    close: { keys: 'mod+k', handledBy: 'registry' },
    navigate: { keys: 'up down', handledBy: 'component' },
    collapse: { keys: 'left right', handledBy: 'component' },
    open: { keys: 'enter', handledBy: 'component' },
    addLocation: { keys: 'shift+enter', handledBy: 'component' },
    locations: { keys: '@', handledBy: 'component' },
    routes: { keys: '#', handledBy: 'component' },
    clear: { keys: 'escape', handledBy: 'component' },
  },
  table: {
    moveFields: { keys: 'tab enter', handledBy: 'component' },
    selectCells: {
      keys: 'mod',
      handledBy: 'component',
      with: 'shortcuts.with.clickOrDrag',
    },
    extendSelection: { keys: 'shift+up shift+down', handledBy: 'component' },
    saveColumn: { keys: 'mod+enter', handledBy: 'component' },
    deselectRows: { keys: 'escape', handledBy: 'component' },
    // F8 types nothing in a field, and no browser or screen reader has it
    nextToCheck: { keys: 'f8', handledBy: 'registry' },
    previousToCheck: { keys: 'shift+f8', handledBy: 'registry' },
  },
  displays: {
    byNumber: { keys: '1 2 3', handledBy: 'component' },
  },
} as const satisfies Record<string, Record<string, ShortcutDefinition>>

type Definitions = typeof shortcutDefinitions

export type ShortcutGroup = keyof Definitions

/** Every shortcut's id, like `"global.search"` */
export type ShortcutId = {
  [G in ShortcutGroup]: `${G}.${keyof Definitions[G] & string}`
}[ShortcutGroup]

/** The ids of the shortcuts that `useDefinedShortcut` registers */
export type RegisteredShortcutId = {
  [G in ShortcutGroup]: {
    [N in keyof Definitions[G] & string]: Definitions[G][N] extends {
      handledBy: 'registry'
    }
      ? `${G}.${N}`
      : never
  }[keyof Definitions[G] & string]
}[ShortcutGroup]

export function getShortcutDefinition(id: ShortcutId): ShortcutDefinition {
  const [group, name] = id.split('.') as [ShortcutGroup, string]
  return (shortcutDefinitions[group] as Record<string, ShortcutDefinition>)[
    name
  ]
}

/** The i18n key of a shortcut's description */
export function shortcutDescriptionKey(id: ShortcutId): string {
  return `shortcuts.${id}`
}

/** The i18n key of a group's title */
export function shortcutGroupKey(group: ShortcutGroup): string {
  return `shortcuts.groups.${group}`
}

/** The groups with their shortcut ids, in the order of the definitions */
export function shortcutGroups(): {
  group: ShortcutGroup
  ids: ShortcutId[]
}[] {
  return (Object.keys(shortcutDefinitions) as ShortcutGroup[]).map((group) => ({
    group,
    ids: Object.keys(shortcutDefinitions[group]).map(
      (name) => `${group}.${name}` as ShortcutId,
    ),
  }))
}

/** Each alternative of a definition's keys, like `["up", "down"]` */
export function shortcutAlternatives(keys: string): string[] {
  return keys.split(' ').filter(Boolean)
}

const COMMAND_MODIFIERS = new Set([
  'mod',
  'ctrl',
  'control',
  'alt',
  'option',
  'meta',
  'cmd',
  'command',
])

/**
 * Whether one of the alternatives is a character key (a letter, digit or
 * symbol) without Command, Control or Option, like `"?"` or `"shift+a"`.
 * WCAG 2.1.4 requires that these can be turned off. Keys like Escape or the
 * arrows are not characters.
 */
export function isSingleKeyShortcut(keys: string): boolean {
  return shortcutAlternatives(keys).some((alternative) => {
    const parts = alternative.toLowerCase().split('+')
    const key = parts.at(-1) ?? ''
    return (
      key.length === 1 &&
      parts.slice(0, -1).every((modifier) => !COMMAND_MODIFIERS.has(modifier))
    )
  })
}
