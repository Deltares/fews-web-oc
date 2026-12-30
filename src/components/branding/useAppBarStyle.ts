import {
  computed,
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type ComponentPublicInstance,
  type Ref,
  type StyleValue,
} from 'vue'
import {
  dimmedOnAppBar,
  isDarkBackground,
  isIconVisibleOnAppBar,
} from '@/services/useBranding/appBar'
import { useTheme } from '@/services/useTheme'
import {
  APP_BAR_TEXT_VARIABLE,
  setAppBarColors,
  useBranding,
} from '@/services/useBranding'

/**
 * The colour and style of the app bar, from the CSS variables of the
 * custom style sheet and the branding (#2459): `--weboc-app-bar-bg-color`,
 * `--weboc-app-bar-bg-image` and `--weboc-app-bar-color` (the text, only set
 * by the branding). Also sets `<meta name="theme-color">` and tells the
 * branding the colours of the bar as shown, so the app bar logo matches the
 * text and icons on it. Call `update` again when the custom style sheet has loaded.
 */
export function useAppBarStyle(
  appBar: Readonly<
    Ref<Pick<ComponentPublicInstance, '$el'> | null | undefined>
  >,
) {
  const color = ref('')
  /** The text as shown; without one configured, what contrasts with the bar */
  const textColor = ref<string>()
  const dimmedColor = ref<string>()
  /** Warning icons have the colour of the text where orange is not visible */
  const warningColor = ref<string>()
  /** Then the text on a warning fill has the colour of the bar */
  const onWarningColor = ref<string>()
  const style = computed<StyleValue>(() => ({
    backgroundColor: color.value,
    backgroundImage: 'var(--weboc-app-bar-bg-image)',
    backgroundSize: 'cover',

    '--ui-button-text-text': 'currentColor',
    color: textColor.value,
    '--weboc-app-bar-dimmed': dimmedColor.value ?? 'currentColor',
    '--ui-warning': warningColor.value,
    '--ui-on-warning': onWarningColor.value,
  }))
  const { name: themeName } = useTheme()
  const { config } = useBranding()

  function element(): HTMLElement | undefined {
    return appBar.value?.$el instanceof HTMLElement
      ? appBar.value.$el
      : undefined
  }

  function update() {
    const variables = getComputedStyle(element() ?? document.documentElement)
    color.value = variables.getPropertyValue('--weboc-app-bar-bg-color').trim()
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', color.value)
    }

    nextTick(() => {
      const bar = element()
      if (!bar) return setAppBarColors()
      const shown = getComputedStyle(bar)
      const background = shown.backgroundColor
      // Read here, so an earlier update never sets an outdated colour
      const text = shown.getPropertyValue(APP_BAR_TEXT_VARIABLE).trim()
      const dark = isDarkBackground(background)
      const contrast = dark ? 'white' : 'black'
      textColor.value = text || (dark === undefined ? undefined : contrast)
      nextTick(() => {
        const { color: shownText } = getComputedStyle(bar)
        setAppBarColors({ background, text: shownText })
        dimmedColor.value = dimmedOnAppBar(background, shownText)
        const warning = getComputedStyle(
          document.documentElement,
        ).getPropertyValue('--ui-warning')
        const isVisible = isIconVisibleOnAppBar(background, warning)
        warningColor.value = isVisible ? undefined : 'currentColor'
        onWarningColor.value = isVisible ? undefined : background
      })
    })
  }

  onMounted(update)
  onUnmounted(() => setAppBarColors())
  watch([themeName, config], () => nextTick(update), { immediate: true })

  return { color, style, update }
}
