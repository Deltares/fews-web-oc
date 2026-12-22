<template>
  <slot />
</template>

<script setup lang="ts">
/**
 * Renders its slot and nothing else. A ui-sdk part calls its slot as a plain
 * function, so Vue can't track it and renders the components in it again with
 * every render of the part: each frame while dragging. In a component of its
 * own the slot is tracked, and only renders when what it uses changes.
 */
</script>
