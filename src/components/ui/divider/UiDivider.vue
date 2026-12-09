<template>
  <Separator
    :orientation="vertical ? 'vertical' : 'horizontal'"
    :decorative="decorative"
    data-name="ui-divider"
    :class="[
      'tw:m-0 tw:shrink-0 tw:border-0 tw:bg-(--ui-border)',
      vertical
        ? 'tw:self-stretch tw:w-(--ui-border-width) tw:min-h-4'
        : 'tw:block tw:w-full tw:h-(--ui-border-width)',
    ]"
  />
</template>

<script setup lang="ts">
/**
 * A line between groups of content, the replacement of v-divider, as thick
 * as --ui-border-width. A separator for assistive technology unless it is
 * `decorative`. A `vertical` divider stretches to the height of its row.
 */
import { Separator } from '@ui-sdk/vue/separator'

withDefaults(defineProps<{ vertical?: boolean; decorative?: boolean }>(), {
  vertical: false,
  decorative: false,
})
</script>
