<template>
  <ToggleGroup
    :value="value"
    :multiple="multiple"
    :deselectable="!mandatory"
    :disabled="disabled"
    data-name="ui-chip-group"
    class="tw:flex tw:items-center tw:gap-2"
    :class="
      column
        ? 'tw:flex-wrap'
        : 'tw:overflow-x-auto tw:-m-[max(0.25rem,calc((var(--ui-target-size)-var(--ui-chip-height))/2))] tw:p-[max(0.25rem,calc((var(--ui-target-size)-var(--ui-chip-height))/2))]'
    "
    @value-change="onValueChange"
  >
    <slot />
  </ToggleGroup>
</template>

<script setup lang="ts">
// overflow-x-auto clips focus rings and touch hit areas: the padding makes room
// for them, the negative margin keeps the layout.
import { computed } from 'vue'
import { ToggleGroup } from '@ui-sdk/vue/toggle'
import { provideChipGroup } from './chip'
import {
  fromToggleValue,
  toToggleValue,
  type ToggleValue,
} from '../button/toggle'

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    mandatory?: boolean
    disabled?: boolean
    column?: boolean
  }>(),
  { multiple: false, mandatory: false, disabled: false, column: false },
)

const model = defineModel<ToggleValue>({ default: null })

const value = computed(() => toToggleValue(model.value))

function onValueChange(next: string[]) {
  model.value = fromToggleValue(next, props.multiple)
}

provideChipGroup()
</script>
