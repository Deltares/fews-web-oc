<template>
  <component
    :is="tag"
    data-name="ui-theme-provider"
    :data-theme="theme"
    :class="[
      theme && `v-theme--${theme}`,
      withBackground && 'tw:bg-(--ui-background) tw:text-(--ui-on-surface)',
    ]"
  >
    <slot />
  </component>
</template>

<script setup lang="ts">
/**
 * Gives part of the page another theme, in place of `v-theme-provider`:
 * the tokens follow `data-theme`. Without `theme` it keeps the surrounding
 * one; `withBackground` paints the theme's background and text colour, e.g.
 * to make an overlay on a map readable.
 *
 * The `v-theme--*` class also switches Vuetify's colour variables, so
 * Vuetify classes such as `bg-surface` follow, but Vuetify components take
 * their theme from Vue, not the page: until they are migrated, wrap them in
 * a `v-theme-provider` with the same theme.
 */
import { providePlaceTheme } from './placeTheme'

const props = withDefaults(
  defineProps<{
    theme?: 'light' | 'dark'
    withBackground?: boolean
    tag?: string
  }>(),
  {
    theme: undefined,
    withBackground: false,
    tag: 'div',
  },
)
providePlaceTheme(() => props.theme)
</script>
