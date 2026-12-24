import { defineComponent, h, ref } from 'vue'
import WindowComponent from '@/components/general/WindowComponent.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  frame,
  frameProps,
  matrixOf,
  type FrameProps,
} from '@/components/ui/storyFrame'
import TimeSeriesSplit from './TimeSeriesSplit.vue'
import TimeSeriesWindowActions from './TimeSeriesWindowActions.vue'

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
    location.value = 'Weir'
    return () =>
      frame(props as FrameProps, () => [
        select('Weir'),
        select('Lock'),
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
              'time-series': ({
                windowActions,
              }: {
                windowActions: InstanceType<
                  typeof TimeSeriesWindowActions
                >['$props']
              }) =>
                location.value &&
                h(
                  WindowComponent,
                  { title: location.value },
                  {
                    'toolbar-append': () =>
                      h(TimeSeriesWindowActions, {
                        ...windowActions,
                        onClose: () => (location.value = undefined),
                      }),
                    default: () =>
                      h('div', { 'data-testid': 'window' }, [
                        `Series of ${location.value}`,
                      ]),
                  },
                ),
            },
          ),
        ),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Split)
