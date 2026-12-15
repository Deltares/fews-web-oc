<template>
  <div
    data-name="ui-layout"
    class="tw:flex tw:flex-col tw:overflow-hidden tw:bg-(--ui-background) tw:text-(--ui-on-surface)"
    :class="fullHeight ? 'tw:h-dvh' : 'tw:h-full'"
  >
    <slot name="top" />
    <div
      data-name="ui-layout-body"
      class="tw:relative tw:flex tw:min-h-0 tw:flex-1"
    >
      <slot />
    </div>
    <slot name="bottom" />
  </div>
</template>

<script setup lang="ts">
/**
 * The app shell, in place of `v-app`/`v-layout`: a column with an app bar
 * (`#top`), a row of drawers and the main content (default slot) and a
 * footer (`#bottom`). It is plain flex layout: the order in the markup is
 * the order on screen, except that a drawer at the `end` always comes last.
 * Nothing is measured or positioned absolutely, unlike Vuetify's layout.
 */
withDefaults(
  defineProps<{
    /** Fill the window (`100dvh`), for the app; else the parent's height */
    fullHeight?: boolean
  }>(),
  { fullHeight: false },
)
</script>
