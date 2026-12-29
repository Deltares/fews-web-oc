<template>
  <span
    v-if="count > 0"
    aria-hidden="true"
    data-name="ui-count-badge"
    :data-count="count > max ? `${max}+` : count"
    :data-quiet="quiet ? '' : undefined"
    :class="[
      'tw:min-w-[1.125rem] tw:rounded-full tw:px-1 tw:text-center tw:text-[0.75rem] tw:leading-[1.125rem] tw:font-semibold tw:tabular-nums tw:pointer-events-none',
      'tw:before:content-[attr(data-count)]',
      inline ? 'tw:inline-block' : 'tw:absolute tw:top-px tw:end-0',
      // The outline sets the badge apart from the icon and the bar
      colors[color][quiet ? 'quiet' : 'loud'],
    ]"
  />
</template>

<script setup lang="ts">
/**
 * A count in the corner of a button. It is hidden from screen readers: give
 * the button an `aria-description` that says what is counted. `quiet` shows
 * the number as an outline, for what needs no attention anymore. The color is
 * `primary` for a count of something that is not wrong.
 *
 * CSS draws the number: it is a mark, not part of the label of the button, so
 * the button keeps a name that does not change with the count.
 */
withDefaults(
  defineProps<{
    count: number
    quiet?: boolean
    color?: 'error' | 'primary'
    /** Without a corner, such as in a menu item */
    inline?: boolean
    max?: number
  }>(),
  { quiet: false, color: 'error', inline: false, max: 99 },
)

// The outline sets the badge apart from the icon and the bar
const colors = {
  error: {
    quiet:
      'tw:bg-(--ui-surface) tw:text-(--ui-error) tw:outline-solid tw:outline-1 tw:-outline-offset-1 tw:outline-(--ui-error)',
    loud: 'tw:bg-(--ui-error) tw:text-(--ui-on-error) tw:outline-solid tw:outline-1 tw:outline-current',
  },
  primary: {
    quiet:
      'tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:outline-solid tw:outline-1 tw:-outline-offset-1 tw:outline-current',
    loud: 'tw:bg-(--ui-primary) tw:text-(--ui-on-primary) tw:outline-solid tw:outline-1 tw:outline-current',
  },
} as const
</script>
