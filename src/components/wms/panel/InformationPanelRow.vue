<template>
  <div class="information-panel-row" data-name="information-panel-row">
    <UiIcon
      v-if="icon"
      :name="icon"
      class="information-panel-row__icon"
      :class="iconClass"
    />
    <span v-else class="information-panel-row__icon" aria-hidden="true" />
    <div class="information-panel-row__content">
      <slot />
    </div>
    <slot name="append" />
  </div>
</template>

<script setup lang="ts">
/**
 * A row of the layer information panel: an icon and its content, aligned
 * with the rows of a UiList.
 */
import UiIcon from '@/components/ui/icon/UiIcon.vue'

interface Props {
  /** Without an icon the content still lines up with the other rows */
  icon?: string
  iconClass?: string
}

defineProps<Props>()
</script>

<style scoped>
.information-panel-row {
  display: flex;
  align-items: flex-start;
  gap: var(--ui-control-gap);
  min-height: var(--ui-item-height);
  padding: 4px var(--ui-control-px);
  font-size: var(--ui-font-size);
}

.information-panel-row__icon {
  flex-shrink: 0;
  width: var(--ui-icon-size);
  /* Centred on the first line, a control or the first line of text */
  margin-block: calc((var(--ui-item-height) - 8px - var(--ui-icon-size)) / 2);
}

.information-panel-row__content {
  display: flex;
  flex: 1 1 0;
  min-width: 0;
  flex-direction: column;
  justify-content: center;
  min-height: calc(var(--ui-item-height) - 8px);
}
</style>
