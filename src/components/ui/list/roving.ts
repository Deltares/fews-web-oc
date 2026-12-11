import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'

export const listActionSelector = '[data-list-action]'
const rootAttribute = 'data-list-nav'

type MoveKey = 'ArrowDown' | 'ArrowUp' | 'Home' | 'End'

/**
 * The index the keyboard moves to in a list of `count` items, or null when the
 * key does not move. Stops at the ends: lists in the app don't wrap.
 */
export function rovingIndex(
  current: number,
  count: number,
  key: string,
): number | null {
  if (count === 0) return null
  switch (key as MoveKey) {
    case 'ArrowDown':
      return current < 0 ? 0 : Math.min(current + 1, count - 1)
    case 'ArrowUp':
      return current < 0 ? count - 1 : Math.max(current - 1, 0)
    case 'Home':
      return 0
    case 'End':
      return count - 1
    default:
      return null
  }
}

function isFocusable(el: HTMLElement): boolean {
  return (
    el.getAttribute('aria-disabled') !== 'true' &&
    el.getClientRects().length > 0
  )
}

/**
 * Roving focus for navigation lists: the list is one tab stop, the arrow keys,
 * Home and End move between its links and buttons. The tab stop is the item
 * last focused, else the active one, else the first. Items are found in the
 * DOM, so nested groups take part, and a nested list with its own `nav` keeps
 * its items to itself.
 */
export function useListRovingFocus(
  root: Readonly<Ref<HTMLElement | null>>,
  enabled: Readonly<Ref<boolean>>,
) {
  let last: HTMLElement | null = null
  let observer: MutationObserver | undefined

  function items(): HTMLElement[] {
    const el = root.value
    if (!el) return []
    return Array.from(
      el.querySelectorAll<HTMLElement>(listActionSelector),
    ).filter((item) => item.closest(`[${rootAttribute}]`) === el)
  }

  function sync() {
    const all = items()
    if (!enabled.value) {
      for (const item of all) item.removeAttribute('tabindex')
      return
    }
    const focusable = all.filter(isFocusable)
    const stop =
      (last && focusable.includes(last) ? last : undefined) ??
      focusable.find(
        (item) =>
          item.hasAttribute('data-active') ||
          item.getAttribute('aria-current') === 'page',
      ) ??
      focusable[0]
    for (const item of all) {
      const tabIndex = item === stop ? '0' : '-1'
      if (item.getAttribute('tabindex') !== tabIndex) {
        item.setAttribute('tabindex', tabIndex)
      }
    }
  }

  function onKeydown(event: KeyboardEvent) {
    if (!enabled.value || event.altKey || event.ctrlKey || event.metaKey) return
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      listActionSelector,
    )
    if (!target) return
    const focusable = items().filter(isFocusable)
    const index = rovingIndex(
      focusable.indexOf(target),
      focusable.length,
      event.key,
    )
    if (index === null) return
    event.preventDefault()
    focusable[index].focus()
  }

  function onFocusin(event: FocusEvent) {
    const target = (event.target as HTMLElement).closest<HTMLElement>(
      listActionSelector,
    )
    if (!target || !items().includes(target)) return
    last = target
    sync()
  }

  function connect(el: HTMLElement) {
    el.setAttribute(rootAttribute, '')
    el.addEventListener('keydown', onKeydown)
    el.addEventListener('focusin', onFocusin)
    observer = new MutationObserver(sync)
    observer.observe(el, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        'aria-disabled',
        'aria-current',
        'data-active',
        'hidden',
      ],
    })
    sync()
  }

  function disconnect(el: HTMLElement) {
    el.removeAttribute(rootAttribute)
    el.removeEventListener('keydown', onKeydown)
    el.removeEventListener('focusin', onFocusin)
    observer?.disconnect()
    observer = undefined
  }

  onMounted(() => {
    watch(
      [root, enabled],
      ([el, on], [oldEl]) => {
        if (oldEl && oldEl !== el) disconnect(oldEl)
        if (el && on && !observer) connect(el)
        if (el && !on && observer) {
          sync()
          disconnect(el)
        }
      },
      { immediate: true },
    )
  })
  onBeforeUnmount(() => {
    if (root.value) disconnect(root.value)
  })

  return { sync }
}
