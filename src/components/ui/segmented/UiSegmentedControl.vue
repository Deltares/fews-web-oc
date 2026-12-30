<template>
  <SegmentedControl
    :value="model"
    :aria-label="label"
    :disabled="disabled"
    :orientation="orientation"
    data-name="ui-segmented-control"
    :class="segmentedControlClasses"
    @value-change="onValueChange"
  >
    <SegmentedControlIndicator :class="segmentedIndicatorClasses" />
    <SegmentedControlItem
      v-for="item in items"
      :key="item.value"
      v-slot="{ state }"
      :value="item.value"
      :disabled="item.disabled"
      :aria-label="item.icon ? item.label : undefined"
      :title="item.icon ? item.label : undefined"
      :class="[
        segmentedItemClasses,
        segmentedItemSizes[size],
        item.icon && segmentedIconItemClasses,
      ]"
    >
      <slot name="item" :item="item" :checked="state.checked">
        <UiIcon v-if="item.icon" :name="item.icon" :class="item.iconClass" />
        {{ item.icon ? '' : item.label }}
        <span v-if="item.count !== undefined" :class="segmentedCountClasses">
          {{ item.count }}
        </span>
      </slot>
    </SegmentedControlItem>
  </SegmentedControl>
</template>

<script
  setup
  lang="ts"
  generic="T extends string, I extends UiSegmentedItem<T>"
>
// One choice from a few, all visible: a radio group with one tab stop, where
// the arrow keys check the next item. Use UiChipGroup for several choices.
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from '@ui-sdk/vue/segmented-control'
import UiIcon from '../icon/UiIcon.vue'
import {
  segmentedControlClasses,
  segmentedCountClasses,
  segmentedIconItemClasses,
  segmentedIndicatorClasses,
  segmentedItemClasses,
  segmentedItemSizes,
  type UiSegmentedSize,
} from './classes'
import type { UiSegmentedItem } from './segmented'

withDefaults(
  defineProps<{
    items: (I & UiSegmentedItem<T>)[]
    label: string
    disabled?: boolean
    orientation?: 'horizontal' | 'vertical'
    /** `bar` in a toolbar that is high enough for controls of 44px */
    size?: UiSegmentedSize
  }>(),
  { disabled: false, orientation: 'horizontal', size: 'sm' },
)

const model = defineModel<T | null>({ default: null })

function onValueChange(value: string | null): void {
  model.value = value as T | null
}
</script>
