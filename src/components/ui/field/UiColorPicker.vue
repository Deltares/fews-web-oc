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
      class="tw:flex tw:flex-col tw:gap-2 tw:w-full tw:max-w-64 tw:data-disabled:opacity-50"
    >
      <ColorPickerArea
        class="tw:relative tw:h-36 tw:w-full tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:cursor-crosshair tw:touch-none"
        style="background: var(--color-area-background)"
      >
        <ColorPickerAreaThumb
          :class="areaThumbClasses"
          style="background: var(--color-picker-color)"
        />
      </ColorPickerArea>
      <ColorPickerSlider
        channel="hue"
        class="tw:relative tw:h-3 tw:w-full tw:rounded-full tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:cursor-pointer tw:touch-none"
        style="background: var(--color-slider-background)"
      >
        <ColorPickerSliderThumb :class="sliderThumbClasses" />
      </ColorPickerSlider>
      <ColorPickerSlider
        v-if="alpha"
        channel="alpha"
        class="tw:relative tw:h-3 tw:w-full tw:rounded-full tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:cursor-pointer tw:touch-none"
        style="background: var(--color-slider-background)"
      >
        <ColorPickerSliderThumb :class="sliderThumbClasses" />
      </ColorPickerSlider>
      <div class="tw:flex tw:items-center tw:gap-(--ui-control-gap)">
        <ColorPickerSwatch
          class="tw:size-(--ui-control-height-sm) tw:shrink-0 tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)"
          style="background: var(--color-picker-color)"
        />
        <ColorPickerInput :aria-label="inputLabel" :class="colorInputClasses" />
      </div>
      <ColorPickerSwatches
        v-if="swatches?.length"
        :aria-label="swatchesLabel"
        class="tw:flex tw:flex-wrap tw:gap-1.5"
      >
        <ColorPickerSwatchItem
          v-for="preset in swatches"
          :key="preset"
          :value="preset"
          :class="swatchItemClasses"
          style="background: var(--color-picker-color)"
        />
      </ColorPickerSwatches>
    </ColorPicker>
  </UiField>
</template>

<script setup lang="ts">
import { computed, useAttrs, type StyleValue } from 'vue'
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
import { focusRingClasses, touchTargetClasses } from '../button/variants'
import { type UiFieldDensity } from './classes'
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
    alpha?: boolean
    swatches?: string[]
    inputLabel?: string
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
    inputLabel: 'Color value',
    swatchesLabel: 'Color presets',
  },
)

const model = defineModel<string>({ default: '#1867c0' })

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const resolvedErrors = computed(() => normalizeErrors(props.errors))

const areaThumbClasses = [
  'tw:size-4 tw:-translate-1/2 tw:rounded-full',
  'tw:border-solid tw:border-2 tw:border-white tw:ring-1 tw:ring-black/30 tw:shadow-(--ui-shadow-raised)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

const sliderThumbClasses = [
  'tw:top-1/2 tw:size-4 tw:-translate-1/2 tw:rounded-full',
  'tw:bg-(--ui-surface) tw:border-solid tw:border-2 tw:border-(--ui-brand) tw:shadow-(--ui-shadow-raised)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')

const colorInputClasses = [
  'tw:min-w-0 tw:flex-1 tw:h-(--ui-control-height) tw:px-(--ui-control-px)',
  'tw:rounded-(--ui-radius-control) tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border)',
  'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size) tw:font-mono',
  focusRingClasses(),
].join(' ')

const swatchItemClasses = [
  'tw:relative tw:size-6 tw:rounded-(--ui-radius-control) tw:p-0',
  'tw:border-solid tw:border-(length:--ui-border-width) tw:border-(--ui-border) tw:cursor-pointer',
  'tw:data-selected:outline-solid tw:data-selected:outline-(length:--ui-ring-width) tw:data-selected:outline-offset-1 tw:data-selected:outline-(--ui-ring)',
  focusRingClasses(),
  touchTargetClasses(),
].join(' ')
</script>
