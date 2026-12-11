<template>
  <Timeline
    data-name="ui-timeline"
    :feed="feed"
    :busy="busy"
    class="tw:m-0 tw:flex tw:flex-col tw:p-0 tw:text-(length:--ui-font-size)"
  >
    <slot />
  </Timeline>
</template>

<script setup lang="ts">
/**
 * Events in order, in place of v-timeline, like the log of a task run. One
 * tab stop; the arrow keys, Home and End move between the events. Links and
 * buttons inside an event stay in the tab order. Put UiTimelineItems in it.
 *
 * As a `feed` (role feed), events are articles that load as they scroll, and
 * PageUp and PageDown move between them; mark it `busy` while it loads.
 */
import { Timeline } from '@ui-sdk/vue/timeline'

withDefaults(
  defineProps<{
    feed?: boolean
    busy?: boolean
  }>(),
  { feed: false, busy: false },
)
</script>
