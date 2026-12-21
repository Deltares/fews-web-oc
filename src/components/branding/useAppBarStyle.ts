import {
  nextTick,
  onMounted,
  onUnmounted,
  ref,
  watch,
  type ComponentPublicInstance,
  type Ref,
  type StyleValue,
} from 'vue'
import { isDarkBackground } from '@/services/useBranding/appBar'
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
  const style = ref<StyleValue>()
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

    const text = variables.getPropertyValue(APP_BAR_TEXT_VARIABLE).trim()
    style.value = {
      backgroundColor: color.value,
      backgroundImage: 'var(--weboc-app-bar-bg-image)',
      backgroundSize: 'cover',

      '--ui-button-text-text': 'currentColor',
      color: text || undefined,
    }

    nextTick(() => {
      const bar = element()
      if (!bar) return setAppBarColors()
      const shown = getComputedStyle(bar)
      const background = shown.backgroundColor
      const dark = isDarkBackground(background)
      if (!text && dark !== undefined)
        bar.style.color = dark ? 'white' : 'black'
      setAppBarColors({ background, text: getComputedStyle(bar).color })
    })
  }

  onMounted(update)
  onUnmounted(() => setAppBarColors())
  watch([themeName, config], () => nextTick(update), { immediate: true })

  return { color, style, update }
}
