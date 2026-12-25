import { inject, onScopeDispose, provide, type InjectionKey } from 'vue'

interface UnsavedWork {
  /** What the work is in, such as the item of a dashboard */
  owner: unknown
  hasWork: () => boolean
  discard: () => void
}

// One for the whole app, so a question about leaving can be for all work
const registry = new Set<UnsavedWork>()
const ownerKey: InjectionKey<() => unknown> = Symbol('unsavedWorkOwner')

/** Tell the components inside this one what their unsaved work belongs to. */
export function provideUnsavedWorkOwner(getOwner: () => unknown): void {
  provide(ownerKey, getOwner)
}

/** Let others ask the user before the unsaved work of this component is lost. */
export function useUnsavedWork(
  hasWork: () => boolean,
  discard: () => void,
): void {
  const getOwner = inject(ownerKey, undefined)
  const work: UnsavedWork = {
    get owner() {
      return getOwner?.()
    },
    hasWork,
    discard,
  }
  registry.add(work)
  onScopeDispose(() => registry.delete(work))
}

export function hasUnsavedWork(owners: unknown[]): boolean {
  return find(owners).length > 0
}

/** Discard the unsaved work of these owners, or all of it. */
export function discardUnsavedWork(owners?: unknown[]): void {
  find(owners).forEach((work) => work.discard())
}

function find(owners?: unknown[]): UnsavedWork[] {
  return [...registry].filter(
    (work) =>
      work.hasWork() && (owners === undefined || owners.includes(work.owner)),
  )
}
