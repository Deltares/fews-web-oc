<template>
  <TimelineItem
    :value="value"
    :status="status"
    data-name="ui-timeline-item"
    :style="colorStyle"
    :class="[
      'tw:grid tw:grid-cols-[var(--ui-icon-size-lg)_minmax(0,1fr)] tw:gap-x-(--ui-control-gap) tw:px-1',
      listRowRadius,
      listFocusRingClasses,
      'tw:outline-none',
    ]"
  >
    <div class="tw:flex tw:flex-col tw:items-center">
      <TimelineMarker
        class="tw:flex tw:shrink-0 tw:items-center tw:justify-center tw:min-h-(--ui-item-height)"
      >
        <slot name="marker">
          <UiIcon
            v-if="icon"
            :name="icon"
            class="tw:text-(--ui-timeline-color)"
          />
          <span
            v-else
            :class="[
              'tw:box-border tw:block tw:size-3 tw:rounded-full tw:border-2 tw:border-solid tw:border-(--ui-timeline-color)',
              status === 'upcoming'
                ? 'tw:bg-(--ui-surface)'
                : 'tw:bg-(--ui-timeline-color)',
              status === 'current' &&
                'tw:outline-2 tw:outline-solid tw:outline-offset-2 tw:outline-(--ui-timeline-color)',
            ]"
          />
        </slot>
      </TimelineMarker>
      <TimelineConnector
        class="tw:w-(--ui-border-width) tw:min-w-px tw:flex-1 tw:bg-(--ui-border) tw:in-data-last:invisible"
      />
    </div>
    <div class="tw:flex tw:min-w-0 tw:flex-col tw:pb-3">
      <div
        class="tw:flex tw:min-h-(--ui-item-height) tw:flex-wrap tw:items-center tw:gap-x-(--ui-control-gap)"
      >
        <TimelineTitle class="tw:min-w-0 tw:font-medium">
          <slot name="title">{{ title }}</slot>
        </TimelineTitle>
        <TimelineTime
          v-if="time || datetime"
          :datetime="datetime"
          class="tw:text-[0.875em] tw:text-(--ui-muted)"
        >
          {{ time ?? datetime }}
        </TimelineTime>
        <span v-if="$slots.append" class="tw:ms-auto tw:flex tw:items-center">
          <slot name="append" />
        </span>
      </div>
      <TimelineDescription
        v-if="description || $slots.description"
        class="tw:text-(--ui-on-surface) tw:whitespace-pre-wrap tw:break-words"
      >
        <slot name="description">{{ description }}</slot>
      </TimelineDescription>
      <slot />
    </div>
  </TimelineItem>
</template>

<script setup lang="ts">
/**
 * An event of a UiTimeline: a marker, a title (which names the event), its
 * time and a description. The marker is a dot in the event's colour, or an
 * icon; `status` marks a step of a process as complete, current or upcoming.
 */
import { computed, type StyleValue } from 'vue'
import {
  TimelineConnector,
  TimelineDescription,
  TimelineItem,
  TimelineMarker,
  TimelineTime,
  TimelineTitle,
} from '@ui-sdk/vue/timeline'
import UiIcon from '../icon/UiIcon.vue'
import { listFocusRingClasses, listRowRadius } from '../list/classes'

const props = withDefaults(
  defineProps<{
    /** Names the event for the controller; generated without it */
    value?: string
    title?: string
    /** The time as shown */
    time?: string
    /** The time for machines, an ISO 8601 string */
    datetime?: string
    description?: string
    icon?: string
    /** A colour token for the marker, like `error` or `warning` @default brand */
    color?: string
    status?: 'complete' | 'current' | 'upcoming'
  }>(),
  {
    value: undefined,
    title: undefined,
    time: undefined,
    datetime: undefined,
    description: undefined,
    icon: undefined,
    color: 'brand',
    status: undefined,
  },
)

const colorStyle = computed<StyleValue>(() => ({
  '--ui-timeline-color': `var(--ui-${props.color})`,
}))
</script>
