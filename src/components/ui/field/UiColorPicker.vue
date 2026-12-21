<template>
  <UiField
    :label="label"
    :name="name"
    :hint="hint"
    :errors="resolvedErrors"
    :disabled="disabled"
    :density="density"
    :class="rootClass"
    :style="rootStyle"
  >
    <ColorPicker
      v-model:value="model"
      :space="space"
      :format="format"
      :disabled="disabled"
      :read-only="readonly"
      :required="required"
      :name="name"
      :aria-label="label ? undefined : ariaLabel"
      data-name="ui-color-picker"
      class="tw:flex tw:flex-col tw:gap-2 tw:w-full tw:max-w-64 tw:data-disabled:opacity-50"
    >
      <ColorPickerArea
        :class="colorAreaClasses"
        style="background: var(--color-area-background)"
      >
        <ColorPickerAreaThumb
          :class="colorAreaThumbClasses"
          style="background: var(--color-picker-color)"
        />
      </ColorPickerArea>
      <ColorPickerSlider
        channel="hue"
        :class="colorSliderClasses"
        style="background: var(--color-slider-background)"
      >
        <ColorPickerSliderThumb :class="colorSliderThumbClasses" />
      </ColorPickerSlider>
      <ColorPickerSlider
        v-if="alpha"
        channel="alpha"
        :class="colorSliderClasses"
        style="background: var(--color-slider-background)"
      >
        <ColorPickerSliderThumb :class="colorSliderThumbClasses" />
      </ColorPickerSlider>
      <div class="tw:flex tw:items-center tw:gap-(--ui-control-gap)">
        <ColorPickerSwatch
          :class="colorSwatchClasses"
          style="background: var(--color-picker-color)"
        />
        <ColorPickerInput
          :aria-label="inputLabel ?? t('common.colorValue')"
          :class="colorInputClasses"
        />
      </div>
      <ColorPickerSwatches
        v-if="swatches?.length"
        :aria-label="swatchesLabel ?? t('common.colorPresets')"
        class="tw:flex tw:flex-wrap tw:gap-1.5"
      >
        <ColorPickerSwatchItem
          v-for="preset in swatches"
          :key="preset"
          :value="preset"
          :class="colorSwatchItemClasses"
          style="background: var(--color-picker-color)"
        />
      </ColorPickerSwatches>
    </ColorPicker>
  </UiField>
</template>

<script setup lang="ts">
/**
 * A color picker in a field, in place of v-color-picker: a saturation and
 * brightness area, a hue slider (and an opacity slider with `alpha`), a text
 * input in `format`, and optional preset `swatches`.
 */
import { computed, useAttrs, type StyleValue } from 'vue'
import { useUiI18n } from '../config'
import type { ColorFormat, ColorPickerSpace } from '@ui-sdk/core/color-picker'
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatch,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from '@ui-sdk/vue/color-picker'
import {
  colorAreaClasses,
  colorAreaThumbClasses,
  colorInputClasses,
  colorSliderClasses,
  colorSliderThumbClasses,
  colorSwatchClasses,
  colorSwatchItemClasses,
  type UiFieldDensity,
} from './classes'
import { normalizeErrors } from './validation'
import UiField from './UiField.vue'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    name?: string
    hint?: string
    errors?: string[]
    disabled?: boolean
    readonly?: boolean
    required?: boolean
    density?: UiFieldDensity
    space?: ColorPickerSpace
    format?: ColorFormat
    /** A slider for the opacity */
    alpha?: boolean
    /** Preset colors to pick from */
    swatches?: string[]
    /** The accessible name of the text input */
    inputLabel?: string
    /** The accessible name of the presets */
    swatchesLabel?: string
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    disabled: false,
    readonly: false,
    required: false,
    density: undefined,
    space: 'hsv',
    format: 'hex',
    alpha: false,
    swatches: undefined,
    inputLabel: undefined,
    swatchesLabel: undefined,
  },
)

const model = defineModel<string>({ default: '#1867c0' })

const { t } = useUiI18n()

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const resolvedErrors = computed(() => normalizeErrors(props.errors))
</script>
