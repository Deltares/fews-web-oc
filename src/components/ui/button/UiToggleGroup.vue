<template>
  <ToggleGroup
    :value="value"
    :multiple="multiple"
    :deselectable="!mandatory"
    :disabled="disabled"
    :orientation="orientation"
    data-name="ui-toggle-group"
    class="tw:inline-flex tw:items-stretch tw:isolate tw:data-[orientation=vertical]:flex-col"
    @value-change="onValueChange"
  >
    <slot />
  </ToggleGroup>
</template>

<script setup lang="ts">
/**
 * Toggles of which one (or with `multiple` several) can be pressed, the
 * replacement of v-btn-toggle. One tab stop, arrow keys move between the
 * toggles (ui-sdk.dev ToggleGroup). v-model is the value of the pressed
 * toggle (or null), or a list with `multiple`. With `mandatory` the pressed
 * toggle cannot be unpressed. Name the group with `aria-label`.
 */
import { computed } from 'vue'
import { ToggleGroup } from '@ui-sdk/vue/toggle'
import { provideButtonGroup } from './group'
import { fromToggleValue, toToggleValue } from './toggle'
import type { UiButtonSize, UiToggleVariant } from './variants'

const props = withDefaults(
  defineProps<{
    multiple?: boolean
    /** One toggle stays pressed (ignored with `multiple`) */
    mandatory?: boolean
    disabled?: boolean
    variant?: UiToggleVariant
    size?: UiButtonSize
    orientation?: 'horizontal' | 'vertical'
  }>(),
  {
    multiple: false,
    mandatory: false,
    disabled: false,
    variant: 'outlined',
    size: undefined,
    orientation: 'horizontal',
  },
)

const model = defineModel<string | string[] | null>({ default: null })

const value = computed(() => toToggleValue(model.value))

function onValueChange(next: string[]) {
  model.value = fromToggleValue(next, props.multiple)
}

provideButtonGroup({
  variant: () => props.variant,
  size: () => props.size,
  vertical: () => props.orientation === 'vertical',
})
</script>
