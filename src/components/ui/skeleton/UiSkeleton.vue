<template>
  <div
    data-name="ui-skeleton"
    :data-type="type"
    :role="label ? 'status' : undefined"
    :aria-hidden="label ? undefined : 'true'"
    class="tw:flex tw:w-full tw:gap-3"
    :class="type === 'image' || type === 'text' ? '' : 'tw:items-center'"
  >
    <span v-if="label" class="tw:sr-only">{{ label }}</span>
    <div
      v-if="type === 'image'"
      :class="[bone, 'tw:w-full tw:rounded-container']"
      :style="{ height: cssLength(height ?? 200) }"
    />
    <div
      v-else-if="type === 'heading'"
      :class="[bone, 'tw:h-[1.5em] tw:w-1/2']"
    />
    <div
      v-else-if="type === 'text'"
      :class="[bone, 'tw:h-[0.75em] tw:w-full']"
    />
    <div
      v-else
      class="tw:flex tw:min-w-0 tw:grow tw:flex-col tw:justify-center tw:gap-2 tw:min-h-(--ui-item-height)"
    >
      <div :class="[bone, 'tw:h-[0.75em] tw:w-3/4']" />
      <div
        v-if="type === 'list-item-two-line'"
        :class="[bone, 'tw:h-[0.625em] tw:w-1/2']"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * A placeholder while content loads, the replacement of v-skeleton-loader.
 * It pulses, unless the user prefers reduced motion. Decorative; give one
 * skeleton of a region a `label` ("Loading locations") to announce it.
 */
export type UiSkeletonType =
  'text' | 'heading' | 'list-item' | 'list-item-two-line' | 'image'

withDefaults(
  defineProps<{
    type?: UiSkeletonType
    /** Height of an image: a number is px, a string a CSS length */
    height?: number | string
    label?: string
  }>(),
  { type: 'text', height: undefined, label: undefined },
)

const bone =
  'tw:block tw:rounded-(--ui-radius-control) tw:bg-[color-mix(in_srgb,var(--ui-contrast)_12%,transparent)] tw:animate-pulse tw:motion-reduce:animate-none'

function cssLength(value: number | string) {
  return typeof value === 'number' ? `${value}px` : value
}
</script>
