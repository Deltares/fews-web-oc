/**
 * Short names for series that are shown together, for the headers of a table
 * or the entries of a legend.
 *
 * Series next to each other whose names start with the same words and that
 * have the same unit form a group. The group has the shared words as title,
 * and each series keeps only what tells it apart:
 *
 *     Turbidity Main Channel Alpha [1] Forecast   NTU
 *     Turbidity Main Channel Beta [1] Forecast    NTU
 *
 * becomes the title "Turbidity Main Channel", the unit "NTU" and the short
 * names "Alpha Forecast" and "Beta Forecast".
 */

export interface SeriesNameInput {
  /** The name of the series as it is configured */
  name: string
  /** The unit of the series; empty or undefined without one */
  unit?: string
}

export interface SeriesNameGroup {
  /**
   * The words that the names of the group start with. Undefined for a
   * series that stands alone: its short name is its full name.
   */
  title: string | undefined
  /** The unit of all series of the group; undefined without a unit */
  unit: string | undefined
  /** The title with the unit, "Turbidity Main Channel [NTU]"; undefined without a title */
  label: string | undefined
  /** The indexes of its series in the input: always next to each other */
  members: number[]
}

export interface SeriesName {
  /** The index of its group in `groups` */
  group: number
  /**
   * What tells the series apart in its group. For a series that stands alone
   * the full name. Unique together with the label of the group.
   */
  shortName: string
  /** The configured name with the unit, "… Alpha [1] Forecast [NTU]" */
  fullName: string
}

export interface SeriesNameGroups {
  /** In the order of the input */
  groups: SeriesNameGroup[]
  /** One per series of the input, in the same order */
  names: SeriesName[]
}

/** "Water level [m]"; the name alone without a unit or when it has the unit */
export function formatNameWithUnit(name: string, unit?: string): string {
  const trimmedName = name.trim()
  const trimmedUnit = unit?.trim()
  if (!trimmedUnit) return trimmedName
  if (
    trimmedName.includes(`[${trimmedUnit}]`) ||
    trimmedName.includes(`(${trimmedUnit})`)
  ) {
    return trimmedName
  }
  return trimmedName ? `${trimmedName} [${trimmedUnit}]` : `[${trimmedUnit}]`
}

interface Item {
  index: number
  words: string[]
  unit: string
}

// "[1]", "(sim)": a remark, which can go when all series of a group have it
const isRemark = (word: string) => /^(\[.*\]|\(.*\))$/.test(word)
const hasText = (word: string) => /[\p{L}\p{N}]/u.test(word)

/**
 * The number of words two names start with alike. Never the whole of a name:
 * each keeps at least one word to tell it apart.
 */
function countSharedWords(a: string[], b: string[]): number {
  const limit = Math.min(a.length, b.length) - 1
  let count = 0
  while (count < limit && a[count] === b[count]) count++
  return Math.max(count, 0)
}

/** Splits a list after each index for which `isEnd` holds */
function splitAfter<T>(items: T[], isEnd: (index: number) => boolean): T[][] {
  const parts: T[][] = []
  let part: T[] = []
  items.forEach((item, index) => {
    part.push(item)
    if (index === items.length - 1 || isEnd(index)) {
      parts.push(part)
      part = []
    }
  })
  return parts
}

/**
 * Splits series with the same first word into groups that share as many
 * words as possible, as long as no series is left alone by it:
 * "Water level A", "Water level B", "Water flow A", "Water flow B" are two
 * groups, "Water level" and "Water flow", not one group "Water".
 */
function refine(items: Item[]): Item[][] {
  if (items.length < 2) return [items]
  const shared = items
    .slice(1)
    .map((item, index) => countSharedWords(items[index].words, item.words))
  const fewest = Math.min(...shared)
  if (shared.every((count) => count === fewest)) return [items]

  const parts = splitAfter(items, (index) => shared[index] === fewest)
  if (parts.some((part) => part.length < 2)) return [items]
  return parts.flatMap(refine)
}

interface GroupTitle {
  /** The shared words without remarks such as "[1]" */
  title: string
  /** The shared words as they are in the names */
  fullTitle: string
  /** The number of words at the start of each name that the title replaces */
  wordCount: number
}

/** The words all series of a group start with, as their title */
function getTitle(items: Item[]): GroupTitle | undefined {
  if (items.length < 2) return undefined
  let wordCount = Infinity
  for (let index = 1; index < items.length; index++) {
    wordCount = Math.min(
      wordCount,
      countSharedWords(items[index - 1].words, items[index].words),
    )
  }
  const words = items[0].words.slice(0, wordCount)
  // "Station A -": a dash or colon at the end joins nothing any more
  while (words.length && !hasText(words.at(-1)!)) words.pop()
  // Only remarks, as in "[1] A" and "[1] B", is no title
  const plain = words.filter((word) => !isRemark(word))
  if (!plain.some(hasText)) return undefined
  return { title: plain.join(' '), fullTitle: words.join(' '), wordCount }
}

function hasDuplicates(values: string[]): boolean {
  return new Set(values).size !== values.length
}

/**
 * The names of a group without its title. Remarks that all its series have
 * are left out, unless that makes two names the same or leaves one empty.
 */
function getShortNames(items: Item[], wordCount: number): string[] {
  const rests = items.map((item) => item.words.slice(wordCount))
  const isSharedRemark = (word: string) =>
    isRemark(word) && rests.every((rest) => rest.includes(word))
  const short = rests.map((rest) =>
    rest.filter((word) => !isSharedRemark(word)).join(' '),
  )
  if (short.some((name) => !name) || hasDuplicates(short)) {
    return rests.map((rest) => rest.join(' '))
  }
  return short
}

/**
 * Groups series by the words their names start with and by their unit.
 *
 * - Names are only cut between words.
 * - Series form a group when they are next to each other in the input, have
 *   the same unit and their names start with the same word or words. Series
 *   with different units are never in one group.
 * - A series that shares nothing with its neighbours stands alone, with its
 *   full name and unit as short name and a group without a title.
 * - A remark in brackets that all series of a group have, such as "[1]", is
 *   not in the title or the short names; it is in the full names. It stays
 *   in the title when two groups would have the same title without it.
 * - No two series get the same label and short name: when their names leave
 *   no other way, the later ones get a number, "Level (2)".
 */
export function groupSeriesNames(
  series: readonly SeriesNameInput[],
): SeriesNameGroups {
  const items: Item[] = series.map((item, index) => ({
    index,
    words: item.name.trim().split(/\s+/).filter(Boolean),
    unit: item.unit?.trim() ?? '',
  }))

  // Next to each other, with the same unit and the same first word
  const candidates = splitAfter(items, (index) => {
    const next = items[index + 1]
    return (
      items[index].unit !== next.unit ||
      countSharedWords(items[index].words, next.words) === 0
    )
  })

  const groups: SeriesNameGroup[] = []
  const names: SeriesName[] = []
  // Per group, its title with the remarks that the title leaves out
  const fullTitles: (string | undefined)[] = []
  const addGroup = (
    members: Item[],
    title: string | undefined,
    shortNames: string[],
    fullTitle = title,
  ) => {
    const unit = members[0].unit || undefined
    fullTitles.push(fullTitle)
    groups.push({
      title,
      unit,
      label: title === undefined ? undefined : formatNameWithUnit(title, unit),
      members: members.map((item) => item.index),
    })
    members.forEach((item, position) => {
      names[item.index] = {
        group: groups.length - 1,
        shortName: shortNames[position],
        fullName: formatNameWithUnit(series[item.index].name, unit),
      }
    })
  }

  for (const group of candidates.flatMap(refine)) {
    const title = getTitle(group)
    if (title) {
      addGroup(
        group,
        title.title,
        getShortNames(group, title.wordCount),
        title.fullTitle,
      )
      continue
    }
    for (const item of group) {
      addGroup([item], undefined, [
        formatNameWithUnit(series[item.index].name, item.unit),
      ])
    }
  }

  keepRemarksOfEqualTitles(groups, fullTitles)
  numberDuplicates(groups, names)
  return { groups, names }
}

/**
 * "Level [1]" and "Level [2]" are both "Level" without their remark: groups
 * that would have the same title keep the remarks in it.
 */
function keepRemarksOfEqualTitles(
  groups: SeriesNameGroup[],
  fullTitles: (string | undefined)[],
) {
  const counts = new Map<string, number>()
  for (const group of groups) {
    if (group.label === undefined) continue
    counts.set(group.label, (counts.get(group.label) ?? 0) + 1)
  }
  for (const [index, group] of groups.entries()) {
    const fullTitle = fullTitles[index]
    if (
      group.label === undefined ||
      fullTitle === undefined ||
      fullTitle === group.title ||
      counts.get(group.label) === 1
    ) {
      continue
    }
    group.title = fullTitle
    group.label = formatNameWithUnit(fullTitle, group.unit)
  }
}

/** Gives the later of two series with the same label and short name a number */
function numberDuplicates(groups: SeriesNameGroup[], names: SeriesName[]) {
  const key = (name: SeriesName) =>
    `${groups[name.group].label ?? ''}\n${name.shortName}`
  const taken = new Set<string>()
  for (const name of names) {
    if (!taken.has(key(name))) {
      taken.add(key(name))
      continue
    }
    const base = name.shortName
    let number = 2
    do {
      name.shortName = `${base} (${number++})`.trim()
    } while (taken.has(key(name)))
    taken.add(key(name))
  }
}
