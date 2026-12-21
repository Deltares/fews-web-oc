<template>
  <UiButton
    :size="compact ? 'sm' : 'md'"
    class="information-panel__tab"
    :class="{ active: isActive, 'information-panel__tab--compact': compact }"
    :active="isActive"
    :aria-pressed="isActive"
    :aria-label="hasText ? undefined : String(value)"
    :prepend-icon="prependIcon"
    :append-icon="appendIcon"
    :style="{
      minWidth: compact ? 'var(--ui-target-size)' : isActive ? '55px' : '30px',
    }"
  >
    <template v-if="hasText">{{ text }}</template>
    <UiIcon v-else-if="icon" :name="icon" size="sm" />
  </UiButton>
</template>

<script setup lang="ts" generic="T">
import { computed } from 'vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'

interface Props {
  isActive: boolean
  value: T
  text?: string
  icon?: string
  activePrependIcon?: string
  compact?: boolean
}

const props = defineProps<Props>()

const hasText = computed<boolean>(
  () => props.text !== undefined && props.text !== '',
)

// The icon follows the text; without text the icon is the content.
const appendIcon = computed<string | undefined>(() =>
  hasText.value ? props.icon : undefined,
)
// Only show the prepend icon for active buttons.
const prependIcon = computed<string | undefined>(() =>
  props.isActive ? props.activePrependIcon : undefined,
)
</script>

<style scoped>
.information-panel__tab {
  padding-inline: 10px;
  text-transform: none;
}

.information-panel__tab.information-panel__tab--compact {
  min-height: var(--ui-target-size);
  padding-inline: 6px;
}
</style>
