import {
  MaybeRefOrGetter,
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue'

/**
 * The number of rules of a loaded style sheet, or undefined when it can't be
 * read, as that of another origin
 */
function countRules(element: HTMLLinkElement) {
  try {
    return element.sheet?.cssRules.length
  } catch {
    return undefined
  }
}

/**
 * Adds the style sheet of `url` to the page while the component is there.
 * `hasFailedCss` stays true while it is loaded again with `retry`, so that
 * what is shown without it stays as it is.
 *
 * A sheet without rules has failed, e.g. a page that is answered in its place.
 * With `isUnread` the rules can't be read: check what the sheet did, and call
 * `reject` when it did nothing.
 */
export function useDynamicCss(url: MaybeRefOrGetter<string>) {
  const hasLoadedCss = ref(false)
  const hasFailedCss = ref(false)
  const isRetrying = ref(false)
  const isUnread = ref(false)
  const link = shallowRef<HTMLLinkElement | null>(null)

  function addCss(_url: string) {
    isUnread.value = false
    const element = document.createElement('link')
    element.rel = 'stylesheet'
    element.href = _url
    // A style sheet that was removed can still answer
    const settle = (isLoaded: boolean) => {
      if (link.value !== element) return
      hasLoadedCss.value = isLoaded
      hasFailedCss.value = !isLoaded
      isRetrying.value = false
    }
    element.onload = () => {
      if (link.value !== element) return
      const rules = countRules(element)
      isUnread.value = rules === undefined
      settle(rules !== 0)
    }
    element.onerror = () => settle(false)
    link.value = element
    document.head.appendChild(element)
  }

  function removeCss() {
    link.value?.remove()
    link.value = null
  }

  function reject() {
    hasLoadedCss.value = false
    hasFailedCss.value = true
  }

  function retry() {
    if (!hasFailedCss.value || isRetrying.value) return
    isRetrying.value = true
    removeCss()
    addCss(toValue(url))
  }

  watch(
    () => toValue(url),
    (newUrl) => {
      // The address of a link is absolute, the one asked for need not be
      if (link.value?.href === new URL(newUrl, document.baseURI).href) return
      removeCss()
      hasLoadedCss.value = false
      hasFailedCss.value = false
      isRetrying.value = false
      addCss(newUrl)
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    removeCss()
  })

  return {
    hasLoadedCss,
    hasFailedCss,
    isRetrying,
    isUnread,
    reject,
    retry,
  }
}
