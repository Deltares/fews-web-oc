import {
  MaybeRefOrGetter,
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue'

/**
 * Adds the style sheet of `url` to the page while the component is there.
 * `hasFailedCss` stays true while it is loaded again with `retry`, so that
 * what is shown without it stays as it is.
 */
export function useDynamicCss(url: MaybeRefOrGetter<string>) {
  const hasLoadedCss = ref(false)
  const hasFailedCss = ref(false)
  const isRetrying = ref(false)
  const link = shallowRef<HTMLLinkElement | null>(null)

  function addCss(_url: string) {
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
    element.onload = () => settle(true)
    element.onerror = () => settle(false)
    link.value = element
    document.head.appendChild(element)
  }

  function removeCss() {
    link.value?.remove()
    link.value = null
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
    retry,
  }
}
