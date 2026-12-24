import { defineComponent, h, ref, type VNode } from 'vue'
import ElevationSlider from './ElevationSlider.vue'
import MapLegend from './MapLegend.vue'
import { elevationSliderStyle } from '@/lib/legend/colourBarLayout'
import { frame, frameProps, type FrameProps } from '@/components/ui/storyFrame'

const colours = [
  '#ffffff',
  '#40e0ff',
  '#0000ff',
  '#ffff00',
  '#ee2222',
  '#aa44aa',
  '#000000',
]

function gradient(values: number[]) {
  return values.map((lowerValue, i) => ({
    lowerValue,
    color: colours[i % colours.length],
    label: String(lowerValue),
  }))
}

const classes = [
  { lowerValue: 0, color: '#40e0ff', label: 'No flooding' },
  { lowerValue: 1, color: '#ffff00', label: 'Minor flooding of low fields' },
  {
    lowerValue: 2,
    color: '#ee2222',
    label: 'Major flooding of roads, houses and other infrastructure',
  },
]

interface StoryProps extends FrameProps {
  /** Width of the map in pixels */
  width?: number
}

const storyProps = {
  ...frameProps,
  width: { type: Number, default: 640 },
}

/**
 * A map of the given width with a scale bar where MapLibre draws it: in a
 * container next to the legend, as in MapComponent.
 */
function onMap(
  props: StoryProps,
  legend: Record<string, unknown>,
  slider?: VNode,
  height = 260,
) {
  return frame(props, () =>
    h(
      'div',
      {
        'data-testid': 'map',
        style: `position: relative; height: ${height}px; width: ${props.width}px; max-width: 100%; background: linear-gradient(120deg, #2c4a2c, #4f6b3a 40%, #1d3f6e)`,
      },
      [
        h(
          'div',
          {
            class: 'maplibregl-ctrl-bottom-right',
            style: 'position: absolute; right: 0; bottom: 0; display: flex',
          },
          h(
            'div',
            {
              'data-testid': 'scale',
              style:
                'width: 100px; margin: 0 10px 10px 0; padding: 0 4px; border: 1px solid; border-top: 0; background: rgb(255 255 255 / 0.75); color: #000; font-size: 0.75rem',
            },
            '50 km',
          ),
        ),
        h('div', [h(MapLegend, legend as any)]),
        slider,
      ],
    ),
  )
}

const story = (legend: Record<string, unknown>) =>
  Object.assign((props: StoryProps) => onMap(props, legend), {
    props: storyProps,
  })

export const Gradient = story({
  title: 'Currents [m/s]',
  colourMap: gradient([0, 0.2, 0.8, 1, 1.2, 1.5, 2]),
})

export const LongLabels = story({
  title:
    'Maximum significant wave height above mean sea level including swell and surge [m]',
  colourMap: gradient([
    0.00001, 0.00002, 0.00005, 0.0001, 0.0002, 0.0005, 0.001, 0.002,
  ]),
})

export const Classes = story({
  title: 'Flood probability for the coming ten days',
  colourMap: classes,
  useGradients: false,
})

/** Any values and title, to check the value sets of tests/e2e/map */
export const Values = Object.assign(
  (props: StoryProps & { title: string; values: number[] }) =>
    onMap(props, {
      title: props.title,
      colourMap: gradient(props.values),
    }),
  { props: { ...storyProps, title: String, values: Array } },
)

export const NoisyValues = story({
  title: 'Depth [m]',
  colourMap: gradient([0.10000000000000003, 123456789.00000001]),
})

export const Steps = story({
  title: 'Depth [m]',
  colourMap: gradient([0, 1, 1, 2]),
})

/**
 * A map with an elevation slider, placed as in SpatialDisplayComponent: with
 * the date time slider below, the legend is 72px and the slider 127px up.
 */
function withElevation(legend: Record<string, unknown>) {
  const Story = defineComponent({
    props: storyProps,
    setup(props) {
      const reach = ref(0)
      return () =>
        onMap(
          props as StoryProps,
          {
            ...legend,
            bottom: '72px',
            onReach: (h: number) => (reach.value = h),
          },
          h(ElevationSlider, {
            minValue: -50,
            maxValue: 0,
            modelValue: -50,
            unit: 'm',
            style: elevationSliderStyle('127px', '72px', reach.value),
          }),
          560,
        )
    },
  })
  return Story
}

export const GradientWithElevation = withElevation({
  title: 'Currents [m/s]',
  colourMap: gradient([0, 0.2, 0.8, 1, 1.2, 1.5, 2]),
})

export const LongWithElevation = withElevation({
  title:
    'Maximum significant wave height above mean sea level including swell and surge [m]',
  colourMap: gradient([0.00001, 0.00002, 0.00005, 0.0001]),
})

export const ClassesWithElevation = withElevation({
  title: 'Flood probability for the coming ten days',
  colourMap: classes,
  useGradients: false,
})

export const NoData = story({ title: 'Currents [m/s]', colourMap: [] })
