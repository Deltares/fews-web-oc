import { isEqual } from 'lodash-es'
import type { AnimatedRasterLayerOptions } from '@/components/wms/AnimatedRasterLayer.vue'
import { getRelativeStartDateForLabel } from '@/lib/aggregation'
import { formatPictureTimes } from '@/lib/map/pictureStatus'

/** What each of the two pictures has for itself; all else is the same */
const OWN = [
  'time',
  'useLastValue',
  'elevation',
  'taskRunId',
  'ensembleSelection',
] as const
type OwnSettings = Pick<AnimatedRasterLayerOptions, (typeof OWN)[number]>

/** The task run of a picture, kept for its name: the list of runs can change */
export interface RunOfPicture {
  workflow?: string
  timeZero?: Date
  /** When it was started, for two runs with the same T0 */
  dispatched?: Date
}

/** The first and last time of what a run has made */
export interface OutputPeriod {
  start: number
  end: number
}

export interface KeptPicture extends OwnSettings {
  layerName: string
  run?: RunOfPicture
  /** Of the run with this id, which was the current one and was not chosen */
  output?: OutputPeriod
}

export function getOwnSettings(picture: OwnSettings): OwnSettings {
  const { time, useLastValue, elevation, taskRunId, ensembleSelection } =
    picture
  return { time, useLastValue, elevation, taskRunId, ensembleSelection }
}

/**
 * The layer of the kept picture. Its period, style, range of colours and units
 * are those of the map now, so that another colour is never another scale.
 */
export function getKeptLayer(
  kept: KeptPicture,
  current: AnimatedRasterLayerOptions,
): AnimatedRasterLayerOptions {
  // The area of the layer is not asked for
  return { ...current, ...getOwnSettings(kept), bbox: undefined }
}

/**
 * Whether a run has all of a picture, with the whole window of a sum. A layer
 * can start with the end of older runs. False when that is not known.
 */
export function isWithinOutput(
  { time, run }: KeptPicture,
  sum: string | undefined,
  { start, end }: OutputPeriod,
): boolean {
  if (!time) return false
  const from = sum ? getSumStart(sum, time, run?.timeZero) : time
  return !!from && from.getTime() >= start && time.getTime() <= end
}

/** Where the window of a sum starts, undefined when that is not known */
export function getSumStart(label: string, time: Date, timeZero?: Date) {
  if (label !== 'to Display Time') {
    return getRelativeStartDateForLabel(label, time)
  }
  return timeZero && timeZero < time ? timeZero : undefined
}

/** Whether there is nothing to compare */
export function isSamePicture(
  first: OwnSettings,
  second: OwnSettings | undefined,
): boolean {
  return (
    !!second &&
    OWN.every(
      // It follows from the time
      (key) => key === 'useLastValue' || isEqual(first[key], second[key]),
    )
  )
}

type Translate = (key: string, named?: Record<string, unknown>) => string

interface NameOptions {
  /** The task run of the picture that is not kept */
  currentRun?: RunOfPicture
  /** Neither has a chosen run, and the current one is newer by now */
  isOfFormerRun?: boolean
  hasMoreEnsembles: boolean
  elevationUnit: string
  /** Also when it is the same */
  withTime?: boolean
}

/** What of the kept picture differs from the one on the map, in short */
export function getKeptName(
  kept: KeptPicture,
  current: OwnSettings | undefined,
  options: NameOptions,
  t: Translate,
): string {
  const differs = (key: keyof OwnSettings) =>
    !isEqual(kept[key], current?.[key])
  const parts: string[] = []
  const { ensembleSelection, taskRunId, elevation } = kept
  if (ensembleSelection && differs('ensembleSelection')) {
    const { ensembleId, ensembleMemberId } = ensembleSelection
    const member = options.hasMoreEnsembles
      ? `${ensembleId} ${ensembleMemberId}`
      : ensembleMemberId
    parts.push(t('ensembles.memberName', { member }))
  }
  const hasTime = options.withTime || differs('time')
  if (options.isOfFormerRun || differs('taskRunId')) {
    // The date of the run is that of the picture, unless it says another one
    const near = hasTime ? kept.time : undefined
    parts.push(
      getRunName(kept.run, options.currentRun, near, t) ||
        (taskRunId ?? t('keptPicture.currentRun')),
    )
  }
  if (typeof elevation === 'number' && differs('elevation')) {
    const level = Number(elevation.toFixed(2))
    parts.push([level, options.elevationUnit].filter(String).join(' '))
  }
  if (kept.time && (hasTime || parts.length === 0)) {
    parts.unshift(formatPictureTimes(kept.time)[0])
  }
  return parts.join(' · ')
}

function getRunName(
  run: RunOfPicture | undefined,
  other: RunOfPicture | undefined,
  near: Date | undefined,
  t: Translate,
): string {
  if (!run?.timeZero) return run?.workflow ?? ''
  const name = `T0 ${formatPictureTimes(run.timeZero, near)[0]}`
  if (run.timeZero.getTime() !== other?.timeZero?.getTime()) return name
  if (run.workflow !== other.workflow) return `${name} ${run.workflow ?? ''}`
  if (!run.dispatched) return name
  const [time] = formatPictureTimes(run.dispatched)
  return `${name}, ${t('keptPicture.started', { time })}`
}
