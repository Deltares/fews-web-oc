<template>
  <slot v-if="!row && !wrap" />
  <div
    v-else
    ref="element"
    v-bind="$attrs"
    :class="{ 'panel-row-part': row }"
    :data-row-keep="(row && keep) || undefined"
  >
    <slot />
  </div>
</template>

<script setup lang="ts">
/**
 * A part of the toolbar of a dashboard panel that goes into the menu of the
 * row when it does not fit, see `usePanelRow`. Elsewhere it is only its
 * content.
 */
import { useTemplateRef } from 'vue'
import {
  type PanelMenuEntry,
  type PanelRowPart,
  usePanelRowPart,
} from '@/services/usePanelRow'

// Without an element of its own it has nothing to put a class on
defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    part: PanelRowPart
    /** What the part is in the menu */
    entries: PanelMenuEntry[]
    /** It is always in the row, such as what shows the name of the panel */
    stays?: boolean
    /** It is shortened to so many px before it goes into the menu */
    keep?: number
    /** Its content is in an element outside a dashboard too */
    wrap?: boolean
  }>(),
  { stays: false, keep: undefined, wrap: false },
)

const element = useTemplateRef<HTMLElement>('element')
const row = usePanelRowPart(props.part, {
  element: () => element.value,
  entries: () => props.entries,
  stays: () => props.stays,
  keep: () => props.keep,
})
</script>
