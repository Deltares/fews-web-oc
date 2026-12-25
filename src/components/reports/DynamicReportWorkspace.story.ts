import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onUnmounted,
  ref,
} from 'vue'
import { RouterView, useRouter } from 'vue-router'
import UiCard from '@/components/ui/card/UiCard.vue'
import DateTimeSlider from '@/components/general/DateTimeSlider.vue'
import { configManager } from '@/services/application-config'
import { provideSelectedDate } from '@/services/useSelectedDate'
import { useTheme } from '@/services/useTheme'
import { getDefaultSettings } from '@/lib/topology/componentSettings'

// The stores it imports read the configuration, which the story sets first
const DynamicReportWorkspace = defineAsyncComponent(
  () => import('./DynamicReportWorkspace.vue'),
)

const parameters = [
  'Water level (m)',
  'Discharge (m³/s)',
  'Temperature (°C)',
  'Salinity (ppt)',
  'Turbidity (NTU)',
]

function createReport(time: string, head: string) {
  const row = (name: string, index: number) =>
    `<tr><td class="name">${name}</td>${parameters
      .map(
        (_, column) => `<td>${(index * 1.7 + column + 0.25).toFixed(2)}</td>`,
      )
      .join('')}</tr>`
  return `<html><head><title>Station forecast</title>${head}</head><body>
    <h3>Station forecast <span id="report-time">${time.slice(11, 16)}</span></h3>
    <p id="comment">Comment of the forecaster.</p>
    <table><thead><tr><th>Station</th>${parameters
      .map((name) => `<th>${name}</th>`)
      .join('')}</tr></thead>
    <tbody>${Array.from({ length: 12 }, (_, index) =>
      row(`Station ${index + 1}`, index),
    ).join('')}</tbody></table>
    <p>Correction: <span data-input-type="number" data-time-series-index="0"
      data-time="${time}">0.10</span></p></body></html>`
}

const tableStyle = `<style>
  table { border-collapse: collapse; }
  thead { background-color: rgb(14, 40, 65); color: rgb(255, 255, 255); }
  th, td { padding: 4px 10px; white-space: nowrap; }
  td { border-bottom: 1px solid rgb(204, 204, 204); }
</style>`

const heads = {
  /** No colours for the report itself, like most reports */
  plain: tableStyle,
  /** Has its own colours for the dark theme */
  dark: `${tableStyle}<style>
    .dark :scope { color: rgb(238, 238, 238); background-color: rgb(20, 30, 40); }
  </style>`,
  /** Has colours for a browser with the dark colour scheme */
  darkQuery: `${tableStyle}<style>
    @media (prefers-color-scheme: dark) { :scope { color: rgb(238, 238, 238); } }
  </style>`,
  /** Has its own paper */
  ownPaper: `${tableStyle}<style>:scope { background-color: rgb(250, 240, 220); }</style>`,
  missing: `${tableStyle}<link rel="stylesheet" href="css/missing.css">`,
  weboc: `<meta name="fews-dynamic-report-styling" content="weboc">${tableStyle}`,
}

const dates = [30, 40, 50].map(
  (minutes) => new Date(Date.UTC(2026, 11, 25, 3, minutes)),
)

/**
 * A report in a box of a given width, with a time slider. `dashboard` shows
 * it like a panel of a dashboard, which has its own scroll container.
 */
export const Report = defineComponent({
  props: {
    kind: { type: String, default: 'plain' },
    /** More styles of the report */
    css: { type: String, default: '' },
    theme: { type: String, default: 'light' },
    width: { type: Number, default: 1000 },
    height: { type: Number, default: 420 },
    dashboard: { type: Boolean, default: false },
  },
  setup(props) {
    configManager.update({
      VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews/`,
    })
    const theme = useTheme()
    const initialSetting = theme.setting.value
    theme.setSetting(props.theme)
    onUnmounted(() => theme.setSetting(initialSetting))

    const selectedDate = ref<Date>(dates[0])
    if (props.dashboard) provideSelectedDate(selectedDate)
    const time = computed(() => selectedDate.value.toISOString())
    const settings = getDefaultSettings()

    const workspace = () =>
      h(DynamicReportWorkspace, {
        class: props.dashboard ? 'tw:overflow-auto tw:flex-1' : undefined,
        html: createReport(
          time.value,
          `${heads[props.kind as keyof typeof heads]}<style>${props.css}</style>`,
        ),
        displayId: 'forecast',
        time: time.value,
        settings,
        canEdit: true,
        showExport: true,
      })

    return () =>
      h('div', { style: 'background: var(--ui-background)' }, [
        // An automatic step, as when following the current time
        h(
          'button',
          {
            onClick: () => {
              const index = dates.indexOf(selectedDate.value)
              selectedDate.value = dates[Math.min(index + 1, 2)]
            },
          },
          'Automatic step',
        ),
        h(
          UiCard,
          {
            class: 'tw:flex tw:flex-col',
            variant: 'outlined',
            'data-testid': 'panel',
            style: `width: ${props.width}px; height: ${props.height}px`,
          },
          workspace,
        ),
        h(DateTimeSlider, {
          dates,
          selectedDate: selectedDate.value,
          doFollowNow: false,
          'onUpdate:selectedDate': (date: Date) => (selectedDate.value = date),
        }),
      ])
  },
})

/**
 * A page with a report in a panel that is hidden, like the panels of a
 * dashboard behind the one that is enlarged.
 */
export const HiddenOnPage = defineComponent({
  setup() {
    const isHidden = ref(false)
    const router = useRouter()
    // A plain function would be a lazy loaded page for the router
    const Page = defineComponent({
      setup: () => () =>
        h(
          'div',
          {
            inert: isHidden.value,
            style: { visibility: isHidden.value ? 'hidden' : 'visible' },
          },
          h(Report, { height: 300 }),
        ),
    })
    const Other = defineComponent({ setup: () => () => h('p', 'Other page') })
    router.addRoute({ path: '/report', component: Page })
    router.addRoute({ path: '/other', component: Other })
    void router.push('/report')

    return () => [
      h('button', { onClick: () => (isHidden.value = true) }, 'Hide panel'),
      h('button', { onClick: () => router.push('/other') }, 'Go away'),
      h(RouterView),
    ]
  },
})
