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
import { Separator } from '@ui-sdk/vue/separator'

withDefaults(defineProps<{ vertical?: boolean; decorative?: boolean }>(), {
  vertical: false,
  decorative: false,
})
</script>
