<template>
  <footer
    data-name="ui-footer"
    class="tw:flex tw:shrink-0 tw:items-center tw:gap-(--ui-control-gap) tw:min-h-(--ui-toolbar-height) tw:px-(--ui-control-px) tw:text-(length:--ui-font-size) tw:bg-(--ui-surface) tw:text-(--ui-on-surface)"
    :class="
      border &&
      'tw:border-0 tw:border-t-solid tw:border-t-(length:--ui-border-width) tw:border-t-(--ui-border)'
    "
  >
    <slot />
  </footer>
</template>

<script setup lang="ts">
/**
 * A bar at the bottom of a layout, drawer or panel, in place of `v-footer`:
 * status text and a few actions in a row (`<UiSpacer />` or `tw:ms-auto`
 * pushes them to the end). It is a `footer` element, which is the
 * `contentinfo` landmark only directly in `body`.
 */
withDefaults(defineProps<{ border?: boolean }>(), { border: false })
</script>
