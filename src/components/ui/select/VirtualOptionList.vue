<template>
  <div
    :ref="bindScroller"
    class="tw:relative tw:overflow-y-auto tw:overscroll-contain"
    :style="{ maxHeight: cssLength(maxHeight) }"
  >
    <div class="tw:relative" :style="{ height: `${size}px` }">
      <template v-for="row in rows" :key="row.key">
        <slot
          v-if="items[row.index]"
          name="item"
          :item="items[row.index]"
          :index="row.index"
          :measure="measure(row.index)"
          :style="rowStyle(row.start)"
        />
      </template>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, type CSSProperties } from 'vue'
import { cssLength, useVirtualizer } from '../virtual/useVirtualizer'
import type { UiSelectItem } from './UiSelect.vue'

const props = withDefaults(
  defineProps<{
    items: readonly UiSelectItem[]
    estimate?: number
    maxHeight?: number | string
  }>(),
  {
    estimate: 36,
    maxHeight: 256,
  },
)

defineSlots<{
  item(props: {
    item: UiSelectItem
    index: number
    measure: (ref: unknown) => void
    style: CSSProperties
  }): unknown
}>()

const highlighted = ref(-1)

const { bindScroller, rows, size, measure, scrollToIndex } = useVirtualizer({
  count: () => props.items.length,
  estimate: () => props.estimate,
  key: (index) => props.items[index]?.value ?? String(index),
  keep: () => (highlighted.value >= 0 ? [highlighted.value] : []),
  deps: () => props.items,
})

function rowStyle(start: number): CSSProperties {
  return {
    position: 'absolute',
    insetInline: 0,
    top: 0,
    transform: `translateY(${start}px)`,
  }
}

function highlight(index: number) {
  highlighted.value = index
  if (index >= 0) scrollToIndex(index)
}

defineExpose({ highlight })
</script>
