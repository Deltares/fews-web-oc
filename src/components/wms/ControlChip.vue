<template>
  <div class="control-chip--container">
    <div class="control-chip__extension-slot">
      <slot name="extension"></slot>
    </div>
    <div role="group" class="map-control control-chip" v-bind="$attrs">
      <slot></slot>
    </div>
  </div>
</template>

<script lang="ts" setup>
/**
 * The container of the custom map controls: a row of buttons and text in the
 * style of the built-in MapLibre control groups (src/assets/maplibre-override.css).
 * Attributes, such as an aria-label, go to the group instead of the container.
 */
defineOptions({ inheritAttrs: false })
</script>

<style scoped>
.control-chip--container {
  z-index: 1000;
  display: block;
  position: relative;
  width: max-content;
  max-width: 100%;
}

.control-chip {
  display: flex;
  align-items: center;
  min-height: var(--ui-control-height);
  max-width: 100%;
  font-size: var(--ui-font-size);
}

/* Room for the extension below the chip, so controls that wrap to the next
   row do not cover it, e.g. on a phone */
.control-chip--container:has(.control-chip__extension-slot button) {
  padding-bottom: calc(var(--ui-control-height) + 4px);
}

.control-chip__extension-slot {
  top: calc(var(--ui-control-height) + 4px);
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: start;
}
</style>
