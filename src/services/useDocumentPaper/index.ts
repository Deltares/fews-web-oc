import { useMediaQuery } from '@vueuse/core'
import { computed, nextTick, readonly, ref, watch } from 'vue'
import { isDarkDocument, isDarkImage } from '@/lib/css/darkDocument'
import { useTheme } from '@/services/useTheme'

/*
 * A white document is the brightest thing on the screen in the dark theme.
 * The WebOC shows it at 80% brightness there: black on it is 13:1, and
 * colours keep their hue.
 *
 * The filter is a class on the element that shows the document, never in the
 * document. So it is not in what is saved, copied, downloaded or exported, and
 * the class does nothing in print.
 */
const DIMMED_CLASS = 'tw:not-print:brightness-80'

/*
 * A page with `color-scheme: dark` and no background shows the element behind
 * it: not the white of paper then, on which its light text cannot be read.
 */
const OWN_DARK_CLASS = 'tw:bg-[Canvas]!'

// The user setting, see userSettings.ts
const isWanted = ref(true)

/** Whether white documents are dimmed in the dark theme; the default is yes */
export function setDocumentDimming(value: unknown): void {
  isWanted.value = value !== false
}

export function usePaperDimming() {
  const { isDark } = useTheme()
  // There the browser gives documents the colours of the system
  const hasForcedColors = useMediaQuery('(forced-colors: active)')
  /** Whether white paper is dimmed now, unless the user wants the original */
  const canDim = computed(() => isDark.value && !hasForcedColors.value)
  /** For the element with white paper */
  const dimmedClass = computed(() =>
    canDim.value && isWanted.value ? DIMMED_CLASS : undefined,
  )
  return { canDim, dimmedClass, isWanted: readonly(isWanted) }
}

// The pages that have the class `dark` from the WebOC and not of their own
const markedPages = new WeakSet<Document>()

function markPage(doc: Document, isDark: boolean): void {
  const { classList } = doc.documentElement
  if (isDark && !classList.contains('dark')) {
    classList.add('dark')
    markedPages.add(doc)
  } else if (!isDark && markedPages.delete(doc)) {
    classList.remove('dark')
  }
}

interface DocumentPaperOptions {
  /** The address of the document */
  src: () => string | null | undefined
  /** Whether the button for the original paper is of use, once it is known */
  onDimmable?: (isDimmable: boolean) => void
  /** Adds the class `dark` to the page in the dark theme, for its own rules */
  markDark?: boolean
}

/**
 * Dims a document in an `<iframe>` or `<img>` in the dark theme, unless it is
 * dark itself. Give the element `paperClass`, and `onPaperLoad` as its `load`
 * listener. Until it is loaded a document counts as white, so there is no
 * flash of white.
 */
export function useDocumentPaper(options: DocumentPaperOptions) {
  const { isDark } = useTheme()
  const { canDim, dimmedClass } = usePaperDimming()
  /** Unknown while the document loads, and while nothing is dimmed */
  const isPaper = ref<boolean>()
  let element: HTMLIFrameElement | HTMLImageElement | undefined

  const paperClass = computed(() =>
    isPaper.value === false ? OWN_DARK_CLASS : dimmedClass.value,
  )

  function reset() {
    isPaper.value = undefined
  }

  function look() {
    if (!element) return
    const doc = 'contentDocument' in element && element.contentDocument
    if (doc && options.markDark) markPage(doc, isDark.value)
    if (!canDim.value) {
      reset()
    } else if ('contentDocument' in element) {
      isPaper.value = !isDarkDocument(element.contentDocument)
    } else {
      isPaper.value = !isDarkImage(element)
    }
  }

  function onPaperLoad(event: Event) {
    element = event.target as HTMLIFrameElement | HTMLImageElement
    look()
    if (!('contentDocument' in element)) return
    const doc = element.contentDocument
    // The page can fade to its dark colours
    doc?.addEventListener('transitionend', ({ target }) => {
      if (target === doc.documentElement || target === doc.body) look()
    })
    // The user follows a link in the document
    doc?.defaultView?.addEventListener('pagehide', reset)
  }

  watch(options.src, () => {
    element = undefined
    reset()
  })
  // The page can follow the theme too
  watch([isDark, canDim], async () => {
    await nextTick()
    requestAnimationFrame(look)
  })
  // While the next document loads the button stays as it is
  watch(
    [canDim, isPaper],
    () => {
      if (!canDim.value) options.onDimmable?.(false)
      else if (isPaper.value !== undefined) options.onDimmable?.(isPaper.value)
    },
    { immediate: true },
  )

  return { paperClass, onPaperLoad }
}
