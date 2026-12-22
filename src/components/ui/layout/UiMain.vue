<template>
  <main
    data-name="ui-main"
    class="tw:relative tw:flex tw:min-h-0 tw:min-w-0 tw:flex-1 tw:flex-col tw:overflow-auto tw:bg-(--ui-surface) tw:[[data-name=ui-layout-body]:has(>[data-name=ui-navigation-drawer][data-expanded])>&]:isolate"
  >
    <slot />
  </main>
</template>

<script setup lang="ts">
/**
 * The main content of a UiLayout, in place of `v-main` (and the `v-sheet`
 * the WebOC puts in it): the `main` landmark, taking the room the drawers
 * leave. It scrolls itself when its content is larger; views that scroll
 * their own parts fill it with `tw:h-full`/`tw:flex-1`.
 *
 * While a rail is expanded over it, it is a stacking context, so a z-index
 * in the content (map controls) stays below the drawer. Not always: content
 * that is shown full screen has to cover the drawers.
 */
</script>
