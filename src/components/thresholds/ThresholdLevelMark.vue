<template>
  <!-- Decoration: the name of the level is next to it -->
  <img
    v-if="icon"
    :src="icon"
    width="16"
    height="16"
    alt=""
    class="threshold-level-mark threshold-level-mark__icon"
  />
  <svg
    v-else
    viewBox="0 0 16 16"
    width="14"
    height="14"
    aria-hidden="true"
    class="threshold-level-mark"
  >
    <rect
      x="2"
      y="2"
      width="12"
      height="12"
      :fill="color || 'none'"
      stroke="currentColor"
      stroke-width="1.5"
    />
  </svg>
</template>

<script setup lang="ts">
defineProps<{ icon?: string; color?: string }>()
</script>

<style scoped>
.threshold-level-mark {
  flex: none;
}

/* An edge, so an icon in a light colour shows on white and a dark one on black */
.threshold-level-mark__icon {
  filter: drop-shadow(0 0 1px var(--ui-on-surface))
    drop-shadow(0 0 0.5px var(--ui-on-surface));
}
</style>
