import type { MapFilterStatus } from './mapFilters'

type Translate = (
  key: string,
  named: Record<string, unknown>,
  plural?: number,
) => string

/** A longer name is cut off, so that the rest of the label can be read */
const MAX_NAME = 24

export function getLevelText(names: string[], t: Translate): string {
  if (names.length > 2)
    return t('mapFilters.levels', { count: names.length }, names.length)
  const short = names.map((name) =>
    name.length > MAX_NAME ? `${name.slice(0, MAX_NAME - 1)}…` : name,
  )
  return t('mapFilters.level', { names: short.join(', ') })
}

/**
 * What the label in the map bar says, the longest form first: all of it, only
 * what matters most, the same in brief, and a number for next to an icon.
 * Hidden crossings come before anything else.
 */
export function getFilterTexts(
  status: MapFilterStatus,
  levelText: string,
  t: Translate,
): string[] {
  const { hiddenCrossings, level, kinds, locationsOff } = status
  const parts: string[] = []
  let brief = ''
  let short = ''
  if (hiddenCrossings > 0) {
    parts.push(
      t('mapFilters.hidden', { count: hiddenCrossings }, hiddenCrossings),
    )
    brief = t('mapFilters.hiddenBrief', { count: hiddenCrossings })
    short = `${hiddenCrossings}`
  }
  if (level) {
    parts.push(`${levelText} · ${t('mapFilters.shown', { ...level })}`)
    const share = `${level.shown}/${level.total}`
    brief ||= `${levelText} · ${share}`
    short ||= share
  }
  // With hidden crossings these are the causes, which are in the panel
  if (hiddenCrossings === 0 && kinds.length > 0) {
    parts.push(t('mapFilters.kindsOff', { count: kinds.length }, kinds.length))
    if (!level) short = `${kinds.length}`
  }
  if (hiddenCrossings === 0 && locationsOff) {
    parts.push(t('mapFilters.locationsOff', {}))
  }
  const main = parts[0] ?? ''
  return [parts.join(' · '), main, brief || main, short]
}
