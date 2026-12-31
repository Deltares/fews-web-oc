import {
  defineAsyncComponent,
  defineComponent,
  h,
  type Component,
  type PropType,
  ref,
} from 'vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { i18n, setI18nLanguage } from '@/plugins/i18n'

const storyOf = (load: () => Promise<Component>) => defineAsyncComponent(load)

/** The screens that are used most, with the made-up data of their own story */
const screens = {
  layout: storyOf(() =>
    import('@/layouts/DefaultLayout.story').then(({ Page }) => Page),
  ),
  search: storyOf(() =>
    import('@/components/dialog/SearchDialog.story').then(({ Tree }) => Tree),
  ),
  logs: storyOf(() =>
    import('@/components/logdisplay/LogDayMarks.story').then(
      ({ Levels }) => Levels,
    ),
  ),
  logPanel: storyOf(() =>
    import('@/components/logdisplay/LogLevelFilter.story').then(
      ({ SidePanel }) => SidePanel,
    ),
  ),
  logMessage: storyOf(() =>
    import('@/components/logdisplay/LogMessageItem.story').then(
      ({ OwnMessage }) => OwnMessage,
    ),
  ),
  table: storyOf(() =>
    import('@/components/table/TimeSeriesTable.story').then(
      ({ EditableCell }) => EditableCell,
    ),
  ),
  importStatus: storyOf(() =>
    import('@/components/systemmonitor/ImportExportStatusComponent.story').then(
      ({ Table }) => Table,
    ),
  ),
  share: defineAsyncComponent(() => import('@/components/share/ShareMenu.vue')),
  settings: storyOf(() =>
    import('@/components/user-settings/UserSettings.story').then(
      ({ Menu }) => Menu,
    ),
  ),
}

/** One of the screens in German, in a frame of its own if `width` is given */
export const Screen = defineComponent({
  props: {
    ...frameProps,
    screen: {
      type: String as PropType<keyof typeof screens>,
      default: 'logs',
    },
    width: { type: Number, default: undefined },
  },
  setup(props) {
    const isGerman = ref(false)
    void setI18nLanguage(i18n, 'de').then(() => (isGerman.value = true))
    return () => {
      if (!isGerman.value) return
      const { theme, density } = props
      const screen: Component = screens[props.screen]
      if (['share', 'table', 'logMessage'].includes(props.screen)) {
        return frame(props as FrameProps, () =>
          h('div', { style: { maxWidth: `${props.width}px` } }, [h(screen)]),
        )
      }
      if (props.screen === 'search') return h(screen)
      if (props.screen === 'layout') return h(screen, { theme })
      // The log panel sets the language and the width by itself
      if (props.screen === 'logPanel') {
        return h(screen, { theme, density, locale: 'de', width: props.width })
      }
      return h(screen, { theme, density })
    }
  },
})
