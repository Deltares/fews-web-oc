<template>
  <component
    :is="tag"
    data-name="ui-toolbar"
    :class="toolbarClasses(color, border)"
  >
    <slot name="prepend" />
    <div
      v-if="title || $slots.title"
      data-name="ui-toolbar-title"
      :class="toolbarTitleClasses"
    >
      <slot name="title">{{ title }}</slot>
    </div>
    <slot />
    <template v-if="$slots.append">
      <div class="tw:ms-auto" aria-hidden="true" />
      <slot name="append" />
    </template>
  </component>
</template>

<script setup lang="ts">
/**
 * A bar with a title and controls, in place of `v-toolbar` and
 * `v-app-bar` (`tag="header"`). It is layout only: every control in it is
 * its own tab stop, as in Vuetify. Put a set of related buttons that should
 * be one tab stop, with arrow keys between them, in `UiToolbarItems`.
 *
 * The `#append` slot sits at the end; use `UiSpacer` for other gaps.
 */
import {
  toolbarClasses,
  toolbarTitleClasses,
  type UiToolbarColor,
} from './classes'

withDefaults(
  defineProps<{
    title?: string
    /** `surface-light` (Vuetify's toolbar), `surface` or `transparent` */
    color?: UiToolbarColor
    /** A line below the bar */
    border?: boolean
    /** `header` for an app bar (the banner landmark at the top level) */
    tag?: 'div' | 'header' | 'nav'
  }>(),
  {
    title: undefined,
    color: 'surface-light',
    border: false,
    tag: 'div',
  },
)
</script>
