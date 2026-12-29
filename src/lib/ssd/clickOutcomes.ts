import { ClickType } from '@deltares/fews-ssd-requests'

export type ClickOutcome =
  | 'worked'
  /** FEWS has nothing to do for this type of click */
  | 'nothing'
  | 'failed'

interface Click {
  panelId: string
  objectId: string
  clickType: string
}

/** The web component asks for the action of both types with each click */
const CLICK_TYPES: string[] = [
  ClickType.LEFTSINGLECLICK,
  ClickType.WEBOCDASHBOARD,
]

/**
 * Collects the outcomes of a click, one for each type of click. Calls
 * `onFailed` once for a click that failed and of which no other type worked.
 */
export function createClickOutcomes(onFailed: (objectId: string) => void) {
  // The outcomes for an object that wait for that of the other type
  const waiting = new Map<string, ClickOutcome[]>()

  return function add(click: Click, outcome: ClickOutcome): void {
    const { panelId, objectId, clickType } = click
    const queueOf = (type: string) => {
      const key = JSON.stringify([panelId, objectId, type])
      const queue = waiting.get(key) ?? []
      waiting.set(key, queue)
      return queue
    }
    queueOf(clickType).push(outcome)
    const queues = CLICK_TYPES.map(queueOf)
    if (queues.some((queue) => queue.length === 0)) return
    const outcomes = queues.map((queue) => queue.shift())
    if (outcomes.includes('failed') && !outcomes.includes('worked')) {
      onFailed(objectId)
    }
  }
}
