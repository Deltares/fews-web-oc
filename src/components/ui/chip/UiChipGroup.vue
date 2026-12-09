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
/**
 * Chips to filter with, the replacement of v-chip-group: every UiChip in it
 * is a toggle with a `value`. v-model is the value of the pressed chip, or
 * a list with `multiple`. `column` wraps the chips onto more lines instead
 * of scrolling. Name the group with `aria-label`.
 */
import { computed } from 'vue'
import { ToggleGroup } from '@ui-sdk/vue/toggle'
import { provideChipGroup } from './chip'
import { fromToggleValue, toToggleValue } from '../button/toggle'

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    mandatory?: boolean
    disabled?: boolean
    column?: boolean
  }>(),
  { multiple: false, mandatory: false, disabled: false, column: false },
)

const model = defineModel<string | string[] | null>({ default: null })

const value = computed(() => toToggleValue(model.value))

function onValueChange(next: string[]) {
  model.value = fromToggleValue(next, props.multiple)
}

provideChipGroup()
</script>
