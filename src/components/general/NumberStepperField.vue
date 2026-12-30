<template>
  <!-- Text input with the same style as TableCellEdit, a number input
       shows spin buttons and Edge may use a comma as decimal separator -->
  <div
    class="number-stepper-field"
    :class="$attrs.class"
    :style="[{ '--number-stepper-field-height': `${height}px` }, rootStyle]"
  >
    <!-- A label, so clicking the prefix focuses the input. It is not part of
         the accessible name of the input, see aria-labelledby below. -->
    <label
      v-if="prefix"
      :for="inputId"
      class="number-stepper-field__prefix"
      aria-hidden="true"
    >
      {{ prefix }}
    </label>
    <!-- Visually hidden, the field is labelled by its context -->
    <label :id="labelId" :for="inputId" class="tw:sr-only">{{ label }}</label>
    <input
      :id="inputId"
      :aria-labelledby="labelId"
      ref="inputElement"
      v-model="modelValue"
      v-bind="inputAttrs"
      class="number-stepper-field__input"
      :style="{ width: `${size}ch` }"
      type="text"
      inputmode="numeric"
      @keydown="onKeydown"
    />
    <!-- Prevent mousedown so the input keeps focus -->
    <div class="number-stepper-field__steppers">
      <button
        type="button"
        tabindex="-1"
        :aria-label="incrementLabel ?? t('common.increase')"
        @mousedown.prevent
        @click="emit('step', 1)"
      >
        <UiIcon name="mdi-chevron-up" :size="iconSize" />
      </button>
      <button
        type="button"
        tabindex="-1"
        :aria-label="decrementLabel ?? t('common.decrease')"
        @mousedown.prevent
        @click="emit('step', -1)"
      >
        <UiIcon name="mdi-chevron-down" :size="iconSize" />
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, ref, useAttrs, useId, type StyleValue } from 'vue'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()

defineOptions({ inheritAttrs: false })

interface Props {
  label: string
  incrementLabel?: string
  decrementLabel?: string
  size?: number
  height?: number
  prefix?: string
}
const {
  incrementLabel,
  decrementLabel,
  size = 6,
  height = 24,
  prefix,
} = defineProps<Props>()

// The steppers share the field height, so scale their icons with it.
const iconSize = computed(() => height / 2)

const modelValue = defineModel<string>({ required: true })
const emit = defineEmits<{ step: [direction: 1 | -1] }>()

const inputElement = ref<HTMLInputElement>()
const inputId = useId()
const labelId = useId()

// Class and style apply to the field, other attributes (e.g. aria-label and
// listeners) to the input.
const attrs = useAttrs()
const rootStyle = computed(() => attrs.style as StyleValue)
const inputAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs
  return rest
})

function onKeydown(e: KeyboardEvent) {
  if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
    e.preventDefault()
    emit('step', e.key === 'ArrowUp' ? 1 : -1)
  }
}

defineExpose({
  focus: () => inputElement.value?.focus(),
  select: () => inputElement.value?.select(),
})
</script>

<style scoped>
/* Same style as the TableCellEdit inputs */
.number-stepper-field {
  display: flex;
  align-items: stretch;
  box-sizing: border-box;
  height: var(--number-stepper-field-height);
  border: var(--ui-border-width) solid var(--ui-control-border);
  border-radius: var(--ui-radius-control);
  background-color: var(--ui-surface);
  color: var(--ui-on-surface);
  transition:
    border-color 120ms ease,
    background-color 120ms ease;
}

.number-stepper-field:hover:not(:focus-within) {
  border-color: var(--ui-muted);
}

.number-stepper-field:focus-within {
  border-color: transparent;
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: -1px;
}

.number-stepper-field__input {
  /* Vuetify hides every input inside a slider container */
  display: block;
  padding: 0px 2px;
  border: 0;
  outline: none;
  color: currentColor;
  background: transparent;
  font: inherit;
  line-height: calc(var(--number-stepper-field-height) - 4px);
}

.number-stepper-field__prefix {
  display: flex;
  align-items: center;
  padding-inline-start: 4px;
  color: var(--ui-muted);
  cursor: text;
  user-select: none;
}

/* Inset in the field, like the spin buttons of a number input */
.number-stepper-field__steppers {
  display: flex;
  flex-direction: column;
  gap: 1px;
  padding: 2px;
}

.number-stepper-field__steppers > button {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  justify-content: center;
  width: calc(var(--number-stepper-field-height) / 2 + 2px);
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 2px;
  color: inherit;
  background: transparent;
  cursor: pointer;
}

.number-stepper-field__steppers > button:hover {
  background-color: var(--ui-hover);
}
</style>
