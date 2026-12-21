import { defineComponent, h, onUnmounted, ref, type PropType } from 'vue'
import { VBtn, VCard, VCardText, VChip, VTextField } from 'vuetify/components'
import UiButton from '../button/UiButton.vue'
import UiSelect from '../select/UiSelect.vue'
import UiTableEditingStory from '../table/UiTableEditing.story.vue'
import { UiMenu } from '../menu/index'
import { items, menu, row } from '../storyParts'
import { frame, type FrameProps } from '../storyFrame'
import { useShape, type ShapeName } from '@/services/useShape'
import { PRESET_NAMES, PRESETS, type PresetName } from '@/services/usePreset'

const shapes: ShapeName[] = ['square', 'rounded', 'pill']
const densities = ['compact', 'comfortable', 'touch'] as const
const themes = ['light', 'dark'] as const

/** A container with the container radius and the raised shadow */
function card(testId: string, content: () => unknown) {
  return h(
    'div',
    {
      'data-testid': testId,
      class:
        'tw:bg-surface-raised tw:text-on-surface tw:shadow-raised tw:rounded-container tw:border-solid tw:border-(length:--ui-border-width) tw:border-border tw:p-3',
      style: 'display: grid; gap: 8px',
    },
    content() as never,
  )
}

/** Our controls: the three button variants, a select and a menu */
function controls(value: { value: string | null }) {
  return h('div', { style: row }, [
    h(UiButton, { variant: 'filled' }, () => 'Save'),
    h(UiButton, { variant: 'outlined' }, () => 'Cancel'),
    h(UiButton, { variant: 'text', 'aria-label': 'Refresh' }, () =>
      h('i', { class: 'mdi mdi-refresh', 'aria-hidden': 'true' }),
    ),
    h(UiSelect, {
      items,
      ariaLabel: 'Parameter',
      modelValue: value.value,
      'onUpdate:modelValue': (v) =>
        (value.value = Array.isArray(v) ? (v[0] ?? null) : v),
    }),
    h(UiMenu, null, menu),
  ])
}

/**
 * Every shape × density × light/dark combination, each in its own frame.
 * Open a menu to see the container radius of a popup.
 */
export const Matrix = defineComponent({
  setup() {
    const value = ref<string | null>('discharge')
    const cell = (props: Required<Omit<FrameProps, 'preset'>>) =>
      h(
        'section',
        {
          'data-testid': `cell-${props.theme}-${props.density}-${props.shape}`,
          'aria-label': `${props.shape}, ${props.density}, ${props.theme}`,
        },
        frame(props, () => [
          h(
            'p',
            { style: 'margin: 0 0 8px; font: 12px monospace' },
            `${props.shape} · ${props.density} · ${props.theme}`,
          ),
          card('card', () => [controls(value)]),
          h(UiTableEditingStory, {
            theme: props.theme,
            density: props.density,
            style: 'padding: 0; min-height: 0; margin-top: 16px',
          }),
        ]),
      )
    return () =>
      h(
        'div',
        {
          style:
            'display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr))',
        },
        themes.flatMap((theme) =>
          densities.flatMap((density) =>
            shapes.map((shape) => cell({ theme, density, shape })),
          ),
        ),
      )
  },
})

/**
 * The style settings on <html>, like in the app: the shape from its setting,
 * border weight, elevation and button text as attributes (set by the
 * organisation, #2416). Our components next to Vuetify ones, which follow
 * through the bridge in src/styles/ui-vuetify.css.
 */
export const OnHtml = defineComponent({
  props: {
    theme: { type: String as PropType<'light' | 'dark'>, default: 'light' },
  },
  setup(props) {
    const shape = useShape()
    const initialShape = shape.name.value
    onUnmounted(() => shape.setShape(initialShape))
    const value = ref<string | null>('discharge')

    const shapeButton = (name: ShapeName) =>
      h(
        UiButton,
        {
          variant: shape.name.value === name ? 'filled' : 'outlined',
          'aria-pressed': String(shape.name.value === name),
          onClick: () => shape.setShape(name),
        },
        () => name,
      )

    const vuetify = () =>
      h(
        VCard,
        // Vuetify follows its own theme, not data-theme on the frame
        { 'data-testid': 'v-card', title: 'Vuetify', theme: props.theme },
        {
          default: () =>
            h(VCardText, () =>
              h('div', { style: row }, [
                h(
                  VBtn,
                  { color: 'primary', variant: 'flat', 'data-testid': 'v-btn' },
                  () => 'Vuetify',
                ),
                h(
                  VBtn,
                  {
                    color: 'primary',
                    variant: 'outlined',
                    'data-testid': 'v-btn-outlined',
                  },
                  () => 'Outlined',
                ),
                h(VBtn, {
                  icon: 'mdi-refresh',
                  variant: 'text',
                  'aria-label': 'Vuetify refresh',
                  'data-testid': 'v-btn-icon',
                }),
                h(VChip, { 'data-testid': 'v-chip' }, () => 'Chip'),
                h(
                  VBtn,
                  {
                    rounded: '0',
                    variant: 'tonal',
                    'data-testid': 'v-btn-rounded-0',
                  },
                  () => 'rounded="0"',
                ),
                h(VTextField, {
                  label: 'Vuetify field',
                  variant: 'outlined',
                  density: 'compact',
                  hideDetails: true,
                  style: 'min-width: 200px',
                  'data-testid': 'v-field',
                }),
              ]),
            ),
        },
      )

    return () =>
      frame({ theme: props.theme }, () => [
        h('div', { style: 'display: grid; gap: 16px' }, [
          h(
            'div',
            { role: 'group', 'aria-label': 'Shape', style: row },
            shapes.map(shapeButton),
          ),
          h('p', { style: 'margin: 0' }, [
            'Shape ',
            h('output', { 'data-testid': 'shape' }, shape.name.value),
          ]),
          card('ui-card', () => [controls(value)]),
          vuetify(),
        ]),
      ])
  },
})

/**
 * Every theme preset (#2470) × light/dark, each in its own frame with the
 * rounded shape, our controls and Vuetify ones. The density is the one of the
 * preset for a mouse. Open a menu to see the container radius of a popup.
 */
export const Presets = defineComponent({
  props: {
    presets: {
      type: Array as PropType<readonly PresetName[]>,
      default: PRESET_NAMES,
    },
  },
  setup(props) {
    const value = ref<string | null>('discharge')
    const cell = (preset: PresetName, theme: 'light' | 'dark') => {
      const density =
        preset === 'material' ? 'compact' : PRESETS[preset].density
      return h(
        'section',
        {
          'data-testid': `preset-${preset}-${theme}`,
          'aria-label': `${preset}, ${theme}`,
        },
        frame({ theme, density, shape: 'rounded', preset }, () => [
          h(
            'p',
            { style: 'margin: 0 0 8px; font: 12px monospace' },
            `${preset} · ${theme}`,
          ),
          card('card', () => [
            controls(value),
            h('div', { style: row }, [
              h(
                VBtn,
                { color: 'primary', variant: 'flat', theme },
                () => 'Vuetify',
              ),
              h(VChip, { theme }, () => 'Chip'),
            ]),
          ]),
          h(UiTableEditingStory, {
            theme,
            density,
            style: 'padding: 0; min-height: 0; margin-top: 16px',
          }),
        ]),
      )
    }
    return () =>
      h(
        'div',
        {
          style:
            'display: grid; grid-template-columns: repeat(auto-fill, minmax(420px, 1fr))',
        },
        props.presets.flatMap((preset) =>
          themes.map((theme) => cell(preset, theme)),
        ),
      )
  },
})
