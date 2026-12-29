import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onScopeDispose,
  ref,
  Suspense,
} from 'vue'
import { createDateRegistry } from '@deltares/fews-web-oc-composables'
import type { TopologyNode } from '@deltares/fews-pi-requests'
import { defineCustomElements } from '@deltares/fews-ssd-webcomponent/loader'
import Alerts from '@/components/general/Alerts.vue'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'
import { getDefaultSettings } from '@/lib/topology/componentSettings'
import type { NavigateRoute } from '@/lib/router'
import { setI18nLanguage, i18n } from '@/plugins/i18n'
import { configManager } from '@/services/application-config'
import { provideDashboardPanels } from '@/services/useDashboardPanel'
import { provideSelectedDate } from '@/services/useSelectedDate'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import SchematicStatusDisplay from './SchematicStatusDisplay.vue'
import { useSsdStoryServer } from './ssdStoryServer'

// Loaded later, as the app does: they import each other
const DashboardItem = defineAsyncComponent(
  () => import('@/components/dashboard/DashboardItem.vue'),
)

const storyProps = {
  ...frameProps,
  width: { type: Number, default: 900 },
  height: { type: Number, default: 400 },
  /** What the server does at the start, see `ssdStoryServer` */
  server: { type: Object, default: () => ({}) },
  locale: { type: String as () => 'en' | 'de', default: 'en' },
}

function useStory(props: { server: object; locale: 'en' | 'de' }) {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${globalThis.location.origin}/test-fews`,
  })
  const { server, stop } = useSsdStoryServer(props.server)
  const formerLocale = i18n.global.locale.value
  void setI18nLanguage(i18n, props.locale)
  onScopeDispose(() => {
    stop()
    void setI18nLanguage(i18n, formerLocale)
  })
  defineCustomElements(globalThis.window)
  return server
}

const button = (text: string, onClick: () => void) =>
  h('button', { type: 'button', onClick }, text)

/** Buttons for what the server does from now on */
function serverButtons(server: ReturnType<typeof useStory>) {
  return [
    button('Server answers', () => {
      Object.assign(server, { drawings: 'ok', list: 'ok', delay: 0 })
      server.answer()
    }),
    button('Drawings fail', () => (server.drawings = 'fail')),
    button('Drawings never come', () => (server.drawings = 'wait')),
    button('Server is slow', () => (server.delay = 3000)),
    button('List fails', () => (server.list = 'fail')),
    button('Clicks fail', () => {
      server.clicks = { LEFTSINGLECLICK: 'fail', WEBOCDASHBOARD: 'fail' }
    }),
  ]
}

/** A display with a time slider of its own. "Pumps" has no dates. */
export const Default = defineComponent({
  props: {
    ...storyProps,
    panel: { type: String, default: 'river' },
    zoom: { type: Boolean, default: false },
  },
  setup(props) {
    const server = useStory(props)
    const panelId = ref(props.panel)
    const objectId = ref('')
    const settings = getDefaultSettings()
    const onNavigate = ({ params }: NavigateRoute) => {
      objectId.value = String(params?.objectId ?? '')
    }
    return () =>
      frame(props as FrameProps, () => [
        h('div', [
          ...['river', 'canal', 'pumps'].map((panel) =>
            button(panel, () => (panelId.value = panel)),
          ),
          ...serverButtons(server),
          h('output', { 'data-testid': 'opened' }, objectId.value),
        ]),
        h(
          'div',
          { style: { width: `${props.width}px`, height: `${props.height}px` } },
          [
            h(SchematicStatusDisplay, {
              panelId: panelId.value,
              groupId: 'story',
              settings: {
                ...settings,
                ssd: { ...settings.ssd, zoomEnabled: props.zoom },
              },
              onNavigate,
            }),
          ],
        ),
        h(Alerts),
      ])
  },
})

/**
 * Panels of a dashboard with one time. The slider goes from two days ago until
 * tomorrow, so it can be outside the dates of the schematics.
 */
export const InDashboard = defineComponent({
  props: {
    ...storyProps,
    panels: { type: Array<string>, default: () => ['river', 'pumps'] },
  },
  setup(props) {
    const server = useStory(props)
    const store = useTopologyNodesStore()
    for (const panel of props.panels) {
      const node = { id: panel, name: panel, scadaPanelId: panel }
      store._idToNodeMap.set(panel, node as TopologyNode)
    }
    const selectedDate = ref<Date>()
    const isBusy = ref(false)
    const doFollowNow = ref(true)
    provideSelectedDate(selectedDate, isBusy, doFollowNow)
    provideDashboardPanels()
    const { combinedDates } = createDateRegistry()
    // The same list until the dates change: with another one the slider goes
    // to the time that it had before
    const outerDates = computed(() => {
      const first = combinedDates.value.at(0)
      const last = combinedDates.value.at(-1)
      if (!first || !last) return []
      const later = (date: Date, hours: number) =>
        new Date(date.getTime() + hours * 3_600_000)
      return [
        later(first, -48),
        later(first, -24),
        ...combinedDates.value,
        later(last, 7),
        later(last, 24),
      ]
    })
    const actionEventBus = { trigger: 0, payload: {} }
    const items = props.panels.map((panel) => ({
      component: 'schematic-status-display',
      topologyNodeId: panel,
    }))
    return () =>
      frame(props as FrameProps, () => [
        h('div', serverButtons(server)),
        h(
          'div',
          {
            style: {
              display: 'flex',
              gap: '8px',
              position: 'relative',
              width: `${props.width}px`,
              height: `${props.height}px`,
            },
          },
          items.map((item, index) =>
            h(Suspense, null, {
              default: () =>
                h(DashboardItem, {
                  item: item as never,
                  siblings: [],
                  actionEventBus,
                  panelId: `0-${index}`,
                }),
            }),
          ),
        ),
        ...(combinedDates.value.length > 0
          ? [
              h(DateTimeSlider, {
                style: { width: `${props.width}px` },
                dates: outerDates.value,
                selectedDate: selectedDate.value,
                'onUpdate:selectedDate': (date: Date) =>
                  (selectedDate.value = date),
                doFollowNow: doFollowNow.value,
                'onUpdate:doFollowNow': (isFollowing: boolean) =>
                  (doFollowNow.value = isFollowing),
                busy: isBusy.value,
                'onUpdate:busy': (busy: boolean) => (isBusy.value = busy),
              }),
            ]
          : []),
      ])
  },
})
