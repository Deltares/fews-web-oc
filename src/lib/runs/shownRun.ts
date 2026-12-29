/** What is known of the run of the picture on a map, as its task run says */
export interface ShownRun {
  /** Undefined as long as that is not known */
  isCurrent?: boolean
  timeZero?: Date
  isWhatIf?: boolean
  /** The description of a what-if run, or else the name of its template */
  name?: string
  workflow?: string
  /**
   * The first and last time that the run has made of the layer. Undefined for
   * a layer that the run did not make
   */
  output?: OutputTimes
}

export interface OutputTimes {
  start?: Date
  end?: Date
}

/** What a map has to say about a run, besides its T0 and age */
export interface RunNotice {
  /** Undefined for the current run, and while that is not known */
  kind?: 'nonCurrent' | 'whatIf'
  /** Not for a what-if where there is nothing else than scenarios */
  isWarning: boolean
  /** As the task run says; undefined as long as that is not known */
  isCurrent?: boolean
  timeZero?: Date
  name?: string
  workflow?: string
  /**
   * The time of the picture is one that the run has nothing for. FEWS can
   * still show a picture, such as the last value
   */
  outside?: { edge: 'starts' | 'ends'; time: Date }
}

interface Options {
  /** The run of the picture, undefined while nothing is known of it */
  run: ShownRun | undefined
  /** The map was asked to show this run, and not just the current one */
  isPicked: boolean
  /** The current runs of the layer are all what-if runs */
  hasOnlyScenarios: boolean
  /** The time of the picture */
  time?: Date
  /**
   * The start of what the picture is of: earlier than `time` for a sum, and
   * undefined where that start is not known
   */
  from?: Date
}

/**
 * Undefined for the current run of the map, when there is nothing to say
 * about it.
 */
export function getRunNotice({
  run,
  isPicked,
  hasOnlyScenarios,
  time,
  from,
}: Options): RunNotice | undefined {
  // The current run is only named when it is one of the scenarios
  if (!isPicked && !(hasOnlyScenarios && run?.isWhatIf)) return undefined
  const { isCurrent, isWhatIf, timeZero, name, workflow, output } = run ?? {}
  let kind: RunNotice['kind']
  if (isWhatIf) kind = 'whatIf'
  else if (isCurrent === false) kind = 'nonCurrent'
  const outside = isPicked ? findOutside(output, time, from) : undefined
  return {
    kind,
    isCurrent,
    isWarning:
      kind === 'nonCurrent' || (isWhatIf === true && !hasOnlyScenarios),
    timeZero,
    name: isWhatIf ? name : undefined,
    workflow,
    outside,
  }
}

/**
 * Only when all of it is outside the output: nothing is known about the times
 * in between
 */
function findOutside(
  output: OutputTimes | undefined,
  time: Date | undefined,
  from: Date | undefined,
): RunNotice['outside'] {
  if (!time) return undefined
  if (output?.start && time < output.start) {
    return { edge: 'starts', time: output.start }
  }
  if (output?.end && from && from > output.end) {
    return { edge: 'ends', time: output.end }
  }
  return undefined
}
