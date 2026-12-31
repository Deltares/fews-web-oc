<template>
  <div ref="rootElement" class="elevation-slider">
    <div class="tw:relative" @keydown.capture="onSliderKeydown">
      <UiSlider
        orientation="vertical"
        :aria-label="t('wms.elevation')"
        :model-value="sliderModelValue"
        :max="sliderMax"
        :min="sliderMin"
        :step="sliderStep"
        @update:model-value="onSliderInput"
      />
      <span
        v-for="tick in new Set(sliderTicks)"
        :key="tick"
        class="tw:absolute tw:pointer-events-none tw:left-1/2 tw:-translate-x-1/2 tw:translate-y-1/2 tw:size-1 tw:rounded-full tw:bg-(--ui-contrast)"
        :style="{ bottom: position(tick) }"
      />
      <div
        class="tw:absolute tw:right-[26px] tw:translate-y-1/2"
        :style="{ bottom: position(sliderModelValue) }"
      >
        <div
          class="slider-chip slider-chip--arrow-right elevation-slider__tooltip"
        >
          <NumberStepperField
            v-if="isEditing"
            ref="tooltipInput"
            v-model="editValue"
            :label="t('wms.elevation')"
            :increment-label="t('wms.increaseElevation')"
            :decrement-label="t('wms.decreaseElevation')"
            @step="stepEditValue"
            @blur="onEditBlur"
            @keydown.stop="onKeydown"
          />
          <button
            v-else
            type="button"
            class="elevation-slider__edit-button"
            @click="activateEdit"
            @keydown.enter.stop.prevent="activateEdit"
            @keydown.space.stop.prevent="activateEdit"
          >
            {{ currentText }}
          </button>
          {{ props.unit }}
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiSlider from '@/components/ui/field/UiSlider.vue'
import { computed, nextTick, ref, watch, watchEffect } from 'vue'
import { useI18n } from 'vue-i18n'
import { scaleLinear } from 'd3-scale'
import { clamp, floatPrecision } from '@/lib/utils/math'
import NumberStepperField from '@/components/general/NumberStepperField.vue'
import '@/assets/slider.css'

const { t } = useI18n()

interface Props {
  modelValue?: number
  minValue?: number
  maxValue?: number
  unit?: string
  ticks?: number[]
}

const props = withDefaults(defineProps<Props>(), {
  modelValue: 0,
  minValue: 0,
  maxValue: -10,
  unit: '',
})
const emit = defineEmits(['update:modelValue'])

const currentValue = ref(props.modelValue)
// Three decimals, as in the caption of a screenshot
const currentText = computed(() =>
  String(Number(currentValue.value.toFixed(3))),
)
const editValue = ref('')
const isEditing = ref(false)

const rootElement = ref<HTMLElement>()
const tooltipInput = ref<InstanceType<typeof NumberStepperField>>()
const sliderInput = () =>
  rootElement.value?.querySelector<HTMLInputElement>('input[type="range"]')
function position(value: number) {
  return (
    ((value - sliderMin.value) / (sliderMax.value - sliderMin.value || 1)) *
      100 +
    '%'
  )
}

const numberOfMarks = 8
const marks = ref<number[]>([])
const sliderPos = ref(0)

// Sort ascending so the lowest tick is at the bottom, as in min/max mode
const sortedTicks = computed(() =>
  [...(props.ticks ?? [])].map(Number).sort((a, b) => a - b),
)

const hasProvidedTicks = computed(() => sortedTicks.value.length > 0)

const positions = computed(() => sortedTicks.value.map((_, i) => i))

const activeTicks = computed(() =>
  hasProvidedTicks.value ? sortedTicks.value : marks.value,
)

const sliderModelValue = computed(() =>
  hasProvidedTicks.value ? sliderPos.value : currentValue.value,
)

const sliderMin = computed(() => (hasProvidedTicks.value ? 0 : props.minValue))

const sliderMax = computed(() =>
  hasProvidedTicks.value ? sortedTicks.value.length - 1 : props.maxValue,
)

const interval = computed(() => {
  return 10 ** -floatPrecision(props.maxValue - props.minValue)
})

const sliderStep = computed(() => (hasProvidedTicks.value ? 1 : interval.value))

const sliderTicks = computed(() =>
  hasProvidedTicks.value ? positions.value : marks.value,
)

const nearestTickIndex = (value: number) => {
  const ticks = sortedTicks.value
  return ticks.reduce(
    (bestIndex, tick, index) =>
      Math.abs(tick - value) < Math.abs(ticks[bestIndex] - value)
        ? index
        : bestIndex,
    0,
  )
}

const syncSliderPosFromValue = (value: number) => {
  if (!hasProvidedTicks.value) return
  sliderPos.value = nearestTickIndex(value)
}

const onInputChange = (value: number) => {
  let nextValue = clamp(value, props.minValue, props.maxValue)
  // With ticks only the tick values are valid elevations
  if (hasProvidedTicks.value) {
    nextValue = sortedTicks.value[nearestTickIndex(nextValue)]
  }
  currentValue.value = nextValue
  syncSliderPosFromValue(nextValue)
  emit('update:modelValue', nextValue)
}

const onSliderInput = (input: number | number[]) => {
  if (Array.isArray(input)) return
  if (hasProvidedTicks.value) {
    onInputChange(sortedTicks.value[input])
    return
  }
  onInputChange(input)
}

// Accept both '.' and ',' as decimal separator, reject anything else
const parseEditValue = (): number | undefined => {
  const text = editValue.value.trim().replace(',', '.')
  if (text === '') return undefined
  const value = Number(text)
  return Number.isFinite(value) ? value : undefined
}

const onKeydown = (e: KeyboardEvent) => {
  if (e.key === 'Enter') {
    acceptEdit()
  } else if (e.key === 'Escape') {
    closeTooltip()
  }
}

const stepEditValue = (direction: 1 | -1) => {
  const value = parseEditValue() ?? currentValue.value
  // Round to avoid floating point noise when stepping from decimal values
  const next = Math.round((value + direction) * 1e6) / 1e6
  editValue.value = String(clamp(next, props.minValue, props.maxValue))
}

function onSliderKeydown(e: KeyboardEvent) {
  if (e.target !== sliderInput()) return
  const ticks = activeTicks.value
  let newValue: number | undefined
  switch (e.key) {
    case 'ArrowRight':
    case 'ArrowUp':
      e.stopPropagation()
      e.preventDefault()
      newValue =
        ticks.find((value) => value > currentValue.value) ?? ticks.at(-1)
      if (newValue !== undefined) onInputChange(newValue)
      break
    case 'ArrowLeft':
    case 'ArrowDown':
      e.stopPropagation()
      e.preventDefault()
      newValue =
        ticks.findLast((value) => value < currentValue.value) ?? ticks.at(0)
      if (newValue !== undefined) onInputChange(newValue)
      break
    case 'Enter':
      e.stopPropagation()
      e.preventDefault()
      activateEdit()
      break
  }
}

const activateEdit = () => {
  isEditing.value = true
  editValue.value = currentText.value
  nextTick(() => {
    tooltipInput.value?.focus()
    tooltipInput.value?.select()
  })
}

const closeTooltip = (refocusSlider = true) => {
  if (!isEditing.value) return
  isEditing.value = false
  if (refocusSlider) sliderInput()?.focus()
}

const commitEdit = () => {
  // Leaving the field as it is must not round the elevation
  if (editValue.value === currentText.value) return
  const value = parseEditValue()
  if (value !== undefined) onInputChange(value)
}

const acceptEdit = () => {
  if (!isEditing.value) return
  commitEdit()
  closeTooltip()
}

// Focus moved elsewhere, so commit without pulling focus back to the slider
const onEditBlur = () => {
  if (!isEditing.value) return
  commitEdit()
  closeTooltip(false)
}

const onValueChange = () => {
  currentValue.value = clamp(props.modelValue, props.minValue, props.maxValue)
  syncSliderPosFromValue(currentValue.value)
}

watch(() => props.modelValue, onValueChange, { immediate: true })

watch(sortedTicks, () => syncSliderPosFromValue(currentValue.value))

// In ticks mode the slider value is a tick index, so expose the elevation
// to assistive technology through aria-valuetext
watchEffect(
  () => {
    const thumb = sliderInput()
    thumb?.setAttribute(
      'aria-valuetext',
      `${currentText.value} ${props.unit}`.trim(),
    )
  },
  { flush: 'post' },
)

watchEffect(() => {
  if (hasProvidedTicks.value) {
    return
  }

  const scale = scaleLinear(
    [props.minValue, props.maxValue],
    [props.minValue, props.maxValue],
  )
  const innerMarks = scale.ticks(numberOfMarks)
  marks.value = [props.minValue, ...innerMarks, props.maxValue]
})
</script>

<style scoped>
.elevation-slider {
  /* Above the map and its legend, below the panels of the controls (3) */
  z-index: 2;
  position: absolute;
  right: 5px;
  bottom: 115px;
  padding: 7px;
}

.elevation-slider :deep([data-slot='slider-control']) {
  height: var(--elevation-slider-height, 200px);
}
.elevation-slider :deep([data-slot='slider-thumb']) {
  background: white;
}
.elevation-slider__tooltip {
  position: relative;
  gap: 4px;
  font-family: var(--font-primary);
  cursor: default;
}

.elevation-slider__edit-button {
  position: relative;
  padding: 0;
  border: 0;
  color: inherit;
  background: transparent;
  font: inherit;
  cursor: pointer;
}

/* For touch up to the end of the chip, and as far as needed before it */
.elevation-slider__edit-button::before {
  content: '';
  position: absolute;
  top: 50%;
  right: -8px;
  width: 100%;
  min-width: var(--ui-target-size);
  height: var(--ui-target-size);
  translate: 0 -50%;
}
</style>
