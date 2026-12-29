import { ClickType } from '@deltares/fews-ssd-requests'

export type ClickOutcome =
  | 'worked'
  /** FEWS has nothing to do for this type of click */
  | 'nothing'
  | 'failed'

interface Action {
  panelId: string
  objectId: string
  clickType: string
}

interface Click {
  key: string
  objectId: string
  /** Undefined while there is no answer for the type of click */
  outcomes: Map<string, ClickOutcome | undefined>
  timer: ReturnType<typeof setTimeout>
}

/** The web component asks for the action of both types with each click */
const CLICK_TYPE_COUNT = [ClickType.LEFTSINGLECLICK, ClickType.WEBOCDASHBOARD]
  .length
/** What has no answer by then has failed */
const TIMEOUT_MS = 60_000

/**
 * Collects the outcomes of a click, one for each type of click. Calls
 * `onFailed` once for a click that failed and of which no other type worked.
 */
export function createClickOutcomes(onFailed: (objectId: string) => void) {
  const clicks: Click[] = []

  const keyOf = ({ panelId, objectId }: Action) =>
    JSON.stringify([panelId, objectId])

  function finish(click: Click) {
    clearTimeout(click.timer)
    clicks.splice(clicks.indexOf(click), 1)
    const outcomes = [...click.outcomes.values()]
    const hasFailed = outcomes.some(
      (outcome) => !outcome || outcome === 'failed',
    )
    const hasWorked = outcomes.some((outcome) => outcome === 'worked')
    if (hasFailed && !hasWorked) onFailed(click.objectId)
  }

  /** The action of one type of click is asked for */
  function onAsked(action: Action) {
    const key = keyOf(action)
    const { objectId, clickType } = action
    let click = clicks.find(
      (click) => click.key === key && !click.outcomes.has(clickType),
    )
    if (!click) {
      const added: Click = {
        key,
        objectId,
        outcomes: new Map(),
        timer: setTimeout(() => finish(added), TIMEOUT_MS),
      }
      clicks.push(added)
      click = added
    }
    click.outcomes.set(clickType, undefined)
  }

  /**
   * The latest click comes first: the answer of an earlier one may never come,
   * and must not be taken from a later one
   */
  function onOutcome(action: Action, outcome: ClickOutcome) {
    const key = keyOf(action)
    const { clickType } = action
    const click = clicks.findLast(
      ({ key: other, outcomes }) =>
        other === key &&
        outcomes.has(clickType) &&
        outcomes.get(clickType) === undefined,
    )
    if (!click) return
    click.outcomes.set(clickType, outcome)
    const answers = [...click.outcomes.values()].filter(Boolean)
    if (answers.length === CLICK_TYPE_COUNT) finish(click)
  }

  function stop() {
    for (const { timer } of clicks) clearTimeout(timer)
    clicks.length = 0
  }

  return { onAsked, onOutcome, stop }
}
