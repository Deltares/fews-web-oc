import { defineComponent, h, ref } from 'vue'
import { UiTooltip } from './index'
import UiButton from '../button/UiButton.vue'
import UiIconButton from '../button/UiIconButton.vue'
import { frame, frameProps, type FrameProps, matrixOf } from '../storyFrame'
import { row } from '../storyParts'

export const Tooltips = defineComponent({
  props: { ...frameProps, delay: { type: Number, default: 500 } },
  setup(props) {
    const clicks = ref(0)
    const count = () => clicks.value++
    return () =>
      frame(props as FrameProps, () => [
        h('div', { style: row }, [
          h(
            UiTooltip,
            { text: 'Refresh', type: 'label', delay: props.delay },
            {
              activator: ({ props: activator }: { props: object }) =>
                h(UiIconButton, {
                  tooltip: false,
                  ...activator,
                  icon: 'mdi-refresh',
                  label: 'Refresh',
                  onClick: count,
                }),
            },
          ),
          h(
            UiTooltip,
            {
              text: 'Downloads the selected time series as CSV',
              side: 'top',
              delay: props.delay,
            },
            {
              activator: ({ props: activator }: { props: object }) =>
                h(UiButton, { ...activator, onClick: count }, () => 'Download'),
            },
          ),
          h(
            UiTooltip,
            {
              text: 'Forecast issued by the national service',
              toggleable: true,
              delay: props.delay,
            },
            {
              activator: ({ props: activator }: { props: object }) =>
                h(UiIconButton, {
                  tooltip: false,
                  ...activator,
                  icon: 'mdi-information-outline',
                  label: 'About this forecast',
                }),
            },
          ),
        ]),
        h('output', { 'data-testid': 'clicks' }, String(clicks.value)),
      ])
  },
})

/** Light and dark, compact and touch, next to each other */
export const Matrix = matrixOf(Tooltips)
