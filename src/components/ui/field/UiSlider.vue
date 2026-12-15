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
      <SliderControl
        :class="
          orientation === 'vertical'
            ? 'tw:flex tw:w-6 tw:h-40 tw:items-center tw:justify-center tw:cursor-pointer tw:touch-none'
            : 'tw:flex tw:h-6 tw:w-full tw:items-center tw:cursor-pointer tw:touch-none'
        "
      >
        <SliderTrack
          :class="
            orientation === 'vertical'
              ? 'tw:relative tw:h-full tw:w-1 tw:rounded-full tw:bg-(--ui-border)'
              : 'tw:relative tw:h-1 tw:w-full tw:rounded-full tw:bg-(--ui-border)'
          "
        >
          <SliderIndicator
            :class="
              orientation === 'vertical'
                ? 'tw:w-full tw:rounded-full tw:bg-(--ui-brand)'
                : 'tw:h-full tw:rounded-full tw:bg-(--ui-brand)'
            "
          />
          <SliderThumb
            v-for="thumb in thumbs"
            :key="thumb.index"
            :index="thumb.index"
            :aria-label="thumb.label"
            :class="thumbClasses"
          />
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
import { touchTargetClasses } from '../button/variants'
import {
  fieldErrorClasses,
  fieldHintClasses,
  fieldLabelClasses,
  fieldRootClasses,
  type UiFieldDensity,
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
    orientation?: 'horizontal' | 'vertical'
    format?: Intl.NumberFormatOptions
    showValue?: boolean
    thumbLabels?: string[]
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

const thumbClasses = [
  'tw:size-4 tw:-translate-1/2 tw:rounded-full',
  'tw:border-solid tw:border-2 tw:border-(--ui-brand) tw:bg-(--ui-surface)',
  'tw:cursor-grab tw:data-dragging:cursor-grabbing',
  'tw:has-[:focus-visible]:outline-solid tw:has-[:focus-visible]:outline-(length:--ui-ring-width) tw:has-[:focus-visible]:outline-offset-(--ui-ring-offset) tw:has-[:focus-visible]:outline-(--ui-ring)',
  touchTargetClasses(),
].join(' ')
</script>
