<template>
  <component
    :is="tag"
    data-name="ui-sheet"
    :class="sheetClasses(variant, color, rounded)"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
/**
 * A plain surface, in place of `v-sheet`: the theme's surface colour and
 * text, with an optional border, shadow and rounded corners.
 */
import { sheetClasses, type UiCardVariant, type UiSheetColor } from './classes'

withDefaults(
  defineProps<{
    variant?: Exclude<UiCardVariant, 'tonal'>
    color?: UiSheetColor
    rounded?: boolean
    tag?: string
  }>(),
  {
    variant: 'flat',
    color: 'surface',
    rounded: false,
    tag: 'div',
  },
)
</script>
