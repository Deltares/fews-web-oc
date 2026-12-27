import { defineComponent, h, ref } from 'vue'
import WindowComponent from '@/components/general/WindowComponent.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import { useHeaderPeriod, usePeriodUse } from '@/services/usePeriodUse'
import TimeSeriesSplit from './TimeSeriesSplit.vue'
import TimeSeriesWindowActions from './TimeSeriesWindowActions.vue'

interface TimeSeriesSlotProps {
  windowActions: InstanceType<typeof TimeSeriesWindowActions>['$props']
}

/** Stands in for a chart in the window */
const Chart = defineComponent({
  props: { location: { type: String, required: true } },
  setup(props) {
    useHeaderPeriod(true, undefined)
    return () => `Series of ${props.location}`
  },
})

function timeSeriesWindow(
  location: string,
  windowActions: TimeSeriesSlotProps['windowActions'],
  onClose: () => void,
) {
  return h(
    WindowComponent,
    { title: location },
    {
      'toolbar-append': () =>
        h(TimeSeriesWindowActions, { ...windowActions, onClose }),
      default: () =>
        h('div', { 'data-testid': 'window' }, [h(Chart, { location })]),
    },
  )
}

/** A display with the time series of a location; narrow, it shows one of them */
export const Split = defineComponent({
  props: {
    ...frameProps,
    width: { type: String, default: '600px' },
    isMap: { type: Boolean, default: true },
  },
  setup(props) {
    const location = ref<string>()
    const select = (id: string) =>
      h(
        UiButton,
        { onClick: () => (location.value = id) },
        () => `Select ${id}`,
      )
    const close = () => (location.value = undefined)
    location.value = 'Weir'
    const { isPeriodUsed } = usePeriodUse()
    return () =>
      frame(props as FrameProps, () => [
        select('Weir'),
        select('Lock'),
        h(
          'output',
          { 'data-testid': 'period-used', hidden: true },
          String(isPeriodUsed.value),
        ),
        h(
          'div',
          {
            'data-testid': 'split',
            style: { height: '200px', width: props.width },
          },
          h(
            TimeSeriesSplit,
            {
              open: !!location.value,
              selection: location.value,
              isMap: props.isMap,
            },
            {
              default: () => h('div', { 'data-testid': 'display' }, 'Rivers'),
              'time-series': ({ windowActions }: TimeSeriesSlotProps) =>
                location.value &&
                timeSeriesWindow(location.value, windowActions, close),
            },
          ),
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Split)
