import {
  computed,
  defineComponent,
  h,
  ref,
  useTemplateRef,
  type VNode,
} from 'vue'
import ElevationSlider from './ElevationSlider.vue'
import MapLegend from './MapLegend.vue'
import type { ThresholdKeyLevel } from '@/lib/thresholds/thresholdKey'
import { useSliderPlacement } from '@/services/useSliderPlacement'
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
  slider?: VNode[],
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
        ...(slider ?? []),
        // Like the controls at the top of the map
        h(
          'div',
          {
            class: 'mapcomponent__controls-container',
            style: 'position: absolute; top: 0; left: 0; height: 56px',
          },
          h('div', { style: 'width: 100px; height: 56px' }),
        ),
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

/** What the colours are of, with what is not in the scale */
export const Heading = story({
  title: 'Classic (max 30 mm/hr)',
  heading: { quantity: 'Precipitation', period: 'sum over 1 d', unit: 'mm' },
  swatches: [{ label: 'No data', color: '#736F6E7F' }],
  note: 'Values above 30 at this time',
  colourMap: gradient([0, 0.1, 1, 2, 3, 5, 10, 20, 30]),
})

/** On a phone the slider has no room for the age of the data */
export const Age = story({
  title: 'Classic (max 30 mm/hr)',
  heading: { quantity: 'Precipitation', period: 'sum over 1 d', unit: 'mm' },
  age: '16 h old',
  colourMap: gradient([0, 0.1, 1, 2, 3, 5, 10, 20, 30]),
})

/** A long name, period and unit, which a narrow phone has no room for */
const longHeading = (quantity: string, period: string) =>
  story({
    title: 'Classic',
    heading: { quantity, period, unit: 'mm/15 min' },
    colourMap: gradient([0, 1, 5, 30]),
  })

export const LongHeading = longHeading(
  'Precipitation of the composite',
  'sum from 25 Dec 12:00',
)

export const LongHeadingGerman = longHeading(
  'Niederschlag aus dem Komposit',
  'Summe seit 25. Dez. 2026 12:00',
)

/** The same for a list of classes */
export const HeadingClasses = story({
  title: 'Radar',
  heading: {
    quantity: 'Composite of all the radars of a made-up region',
    period: 'sum over 15 min',
    unit: 'mm',
  },
  swatches: [{ label: 'Above 2', color: '#aa44aa' }],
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
  return defineComponent({
    props: { ...storyProps, classes: Number, height: Number },
    setup(props) {
      const slider =
        useTemplateRef<InstanceType<typeof ElevationSlider>>('slider')
      const base = useTemplateRef<HTMLElement>('base')
      const element = () => slider.value?.$el as HTMLElement | undefined
      const { placement, reach, style } = useSliderPlacement(
        element,
        () => base.value,
      )
      const legendSlider = computed(() => ({
        element: element(),
        right: placement.value?.right,
        reach: reach.value,
      }))
      return () =>
        onMap(
          props as StoryProps,
          {
            ...legend,
            ...(props.classes && { colourMap: numberedClasses(props.classes) }),
            bottom: '72px',
            slider: legendSlider.value,
          },
          [
            h(ElevationSlider, {
              ref: 'slider',
              minValue: -50,
              maxValue: 0,
              modelValue: -50,
              unit: 'm',
              style: style.value ?? { bottom: '127px' },
            }),
            h('span', {
              ref: 'base',
              style: 'position: absolute; bottom: 127px',
            }),
          ],
          props.height ?? 500,
        )
    },
  })
}

function numberedClasses(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    lowerValue: i,
    color: colours[i % colours.length],
    label: `Class ${i + 1}: flooding of low fields and roads`,
  }))
}

/** Classes with a colour each, to find them in a map screenshot */
export const DistinctClasses = Object.assign(
  (props: StoryProps & { classes: number }) =>
    onMap(
      props,
      {
        title: 'Flood probability',
        useGradients: false,
        bottom: '72px',
        colourMap: numberedClasses(props.classes).map((entry, i) => ({
          ...entry,
          color: `rgb(${i * 10}, 90, 200)`,
        })),
      },
      undefined,
      430,
    ),
  { props: { ...storyProps, classes: Number } },
)

export const ShortClassesWithElevation = withElevation({
  title: 'Risk',
  colourMap: ['Low', 'High'].map((label, i) => ({
    lowerValue: i,
    color: colours[i + 1],
    label,
  })),
  useGradients: false,
})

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

// The threshold levels, above the colours of the grid layer

const triangle = (colour: string, turn = 0) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24"><path fill="${colour}" transform="rotate(${turn} 12 12)" d="M12 2 22 21H2Z"/></svg>`,
  )}`

function level(
  severity: number,
  name: string,
  count: number | undefined,
  ...icons: (string | undefined)[]
): ThresholdKeyLevel {
  return {
    id: `level-${severity}`,
    name,
    severity,
    count,
    isCrossed: true,
    isListed: count !== undefined,
    marks: (icons.length ? icons : [undefined]).map((icon, index) => ({
      icon,
      kindIds: [`kind-${index}`],
    })),
  }
}

const levelSets: Record<string, ThresholdKeyLevel[]> = {
  few: [
    level(3, 'Extreme', 2, triangle('#c00000')),
    level(2, 'Warning', 5, triangle('#e87000')),
    level(1, 'Watch', 12, triangle('#1a55d6')),
  ],
  eight: [8, 7, 6, 5, 4, 3, 2, 1].map((severity) =>
    level(
      severity,
      `Alert ${'I'.repeat(severity)}`,
      severity,
      triangle(`hsl(${240 - severity * 30} 90% 40%)`),
    ),
  ),
  longNames: [
    level(
      2,
      'Water level above the crest of the summer dikes',
      5,
      triangle('#c00000'),
    ),
    level(1, 'Fields along the river are flooded', 12, triangle('#1a55d6')),
  ],
  numbers: [
    level(2, '2', 5, triangle('#c00000')),
    level(1, '1', 12, triangle('#1a55d6')),
  ],
  noNames: [
    level(2, '', undefined, triangle('#c00000')),
    level(1, '', undefined, triangle('#1a55d6')),
  ],
  noIcons: [level(2, 'Warning', 5), level(1, 'Watch', 12)],
  perKind: [
    level(
      2,
      'Warning',
      5,
      triangle('#c00000'),
      triangle('#c00000', 180),
      triangle('#c00000', 90),
      triangle('#c00000', 270),
    ),
    level(1, 'Watch', 12, triangle('#1a55d6'), triangle('#1a55d6', 180)),
  ],
}

/** The levels on a map, with the colours of a grid layer or without them */
export const Levels = defineComponent({
  props: {
    ...storyProps,
    levels: { type: String, default: 'few' },
    /** `gradient`, `classes` or `none` */
    colours: { type: String, default: 'none' },
    height: { type: Number, default: 420 },
    /** As above a time slider */
    bottom: { type: String, default: '0px' },
    canSelect: { type: Boolean, default: true },
    hiddenKinds: { type: Array, default: () => [] },
    isPicture: Boolean,
  },
  setup(props) {
    const selected = ref<string[]>([])
    const colours: Record<string, Record<string, unknown>> = {
      gradient: {
        title: 'Currents [m/s]',
        colourMap: gradient([0, 0.2, 0.8, 1, 1.2, 1.5, 2]),
      },
      classes: {
        title: 'Flood probability for the coming ten days',
        colourMap: classes,
        useGradients: false,
      },
    }
    return () => [
      onMap(
        props as StoryProps,
        {
          ...colours[props.colours],
          levels: levelSets[props.levels],
          selectedLevels: selected.value,
          'onUpdate:selectedLevels': (ids: string[]) => (selected.value = ids),
          canSelectLevels: props.canSelect,
          hiddenKinds: props.hiddenKinds,
          isPicture: props.isPicture,
          bottom: props.bottom,
        },
        undefined,
        props.height,
      ),
      h('output', { 'data-testid': 'selected' }, selected.value.join()),
    ]
  },
})
