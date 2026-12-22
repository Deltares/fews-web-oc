<template>
  <Field
    :name="name"
    :disabled="disabled"
    :invalid="resolvedErrors.length ? true : undefined"
    :data-density="density"
    data-name="ui-slider"
    :class="[fieldRootClasses, rootClass]"
    :style="rootStyle"
  >
    <Slider
      v-model:value="model"
      :min="min"
      :max="max"
      :step="step"
      :large-step="largeStep"
      :orientation="orientation"
      :format="format"
      :disabled="disabled"
      :name="name"
      :aria-label="label ? undefined : ariaLabel"
      class="tw:flex tw:flex-col tw:gap-1 tw:data-disabled:opacity-50"
    >
      <div
        v-if="label || showValue"
        class="tw:flex tw:items-center tw:justify-between tw:gap-2"
      >
        <FieldLabel v-if="label" :class="fieldLabelClasses">
          {{ label }}
        </FieldLabel>
        <SliderValue
          v-if="showValue"
          class="tw:text-(length:--ui-font-size) tw:tabular-nums tw:text-(--ui-muted)"
        />
      </div>
      <SliderControl :class="sliderControlClasses(orientation)">
        <SliderTrack :class="[sliderTrackClasses(orientation), trackClass]">
          <SliderIndicator
            :class="[sliderIndicatorClasses(orientation), indicatorClass]"
          />
          <slot name="track" />
          <SliderThumb
            v-for="thumb in thumbs"
            :key="thumb.index"
            :index="thumb.index"
            :aria-label="thumb.label"
            :class="sliderThumbClasses"
          >
            <slot name="thumb" :index="thumb.index" />
          </SliderThumb>
        </SliderTrack>
      </SliderControl>
    </Slider>
    <FieldDescription v-if="hint" :class="fieldHintClasses">
      {{ hint }}
    </FieldDescription>
    <template v-if="resolvedErrors.length">
      <FieldError
        v-for="error in resolvedErrors"
        :key="error"
        match
        :class="fieldErrorClasses"
      >
        {{ error }}
      </FieldError>
    </template>
    <FieldError v-else :class="fieldErrorClasses" />
  </Field>
</template>

<script setup lang="ts">
/**
 * A slider, in place of v-slider and v-range-slider: an array value gives
 * one thumb per number. Keyboard: the arrow keys step, Page Up and Page Down
 * take `largeStep`, Home and End go to `min` and `max`.
 *
 * The `track` slot draws on the track, below the thumbs, e.g. ticks; the
 * `thumb` slot in each thumb, e.g. a label that moves with it.
 */
import { computed, useAttrs, type StyleValue } from 'vue'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@ui-sdk/vue/field'
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from '@ui-sdk/vue/slider'
import {
  fieldErrorClasses,
  fieldHintClasses,
  fieldLabelClasses,
  fieldRootClasses,
  sliderControlClasses,
  sliderIndicatorClasses,
  sliderThumbClasses,
  sliderTrackClasses,
  type UiFieldDensity,
  type UiSliderOrientation,
} from './classes'
import { normalizeErrors } from './validation'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    label?: string
    ariaLabel?: string
    name?: string
    hint?: string
    errors?: string[]
    disabled?: boolean
    density?: UiFieldDensity
    min?: number
    max?: number
    step?: number
    largeStep?: number
    orientation?: UiSliderOrientation
    /** How the value is shown and announced: number options or a function */
    format?: Intl.NumberFormatOptions | ((value: number) => string)
    /** Show the formatted value next to the label */
    showValue?: boolean
    /** The accessible name of each thumb, for a range */
    thumbLabels?: string[]
    /** Extra classes for the track, e.g. a gradient that shows the scale */
    trackClass?: string
    /** Extra classes for the filled part of the track */
    indicatorClass?: string
  }>(),
  {
    label: undefined,
    ariaLabel: undefined,
    name: undefined,
    hint: undefined,
    errors: () => [],
    disabled: false,
    density: undefined,
    min: 0,
    max: 100,
    step: 1,
    largeStep: undefined,
    orientation: 'horizontal',
    format: undefined,
    showValue: false,
    thumbLabels: undefined,
    trackClass: undefined,
    indicatorClass: undefined,
  },
)

const model = defineModel<number | number[]>({ default: 0 })

const attrs = useAttrs()
const rootClass = computed(() => attrs.class)
const rootStyle = computed(() => attrs.style as StyleValue)

const resolvedErrors = computed(() => normalizeErrors(props.errors))

const thumbs = computed(() => {
  const count = Array.isArray(model.value) ? model.value.length : 1
  return Array.from({ length: count }, (_, index) => ({
    index,
    label:
      props.thumbLabels?.[index] ??
      (!props.label && count === 1 ? props.ariaLabel : undefined),
  }))
})
</script>
