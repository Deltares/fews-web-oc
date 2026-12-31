<script setup lang="ts">
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { useI18n } from 'vue-i18n'
import UiButton from '@/components/ui/button/UiButton.vue'
import { vRestoreStyles } from '@/directives/restoreStyles'
import type { Tag } from '@/lib/charts/tags'

const { t } = useI18n()

defineProps<{ tag: Tag; overlay?: boolean }>()
const emit = defineEmits<{ toggle: [event: MouseEvent | KeyboardEvent] }>()
</script>

<template>
  <UiTooltip :text="tag.tooltip" :disabled="!tag.tooltip">
    <template #activator="{ props: trigger }">
      <UiButton
        v-bind="trigger"
        class="tw:max-w-full tw:data-disabled:opacity-100! tw:[&>span]:min-w-0"
        size="sm"
        :aria-pressed="!tag.disabled"
        :variant="overlay || tag.disabled ? 'text' : 'tonal'"
        @click="emit('toggle', $event)"
        :disabled="!tag.interactive"
      >
        <div
          v-if="tag.legendSvg"
          class="legend-symbol tw:me-2"
          :class="{ hidden: tag.disabled }"
          v-html="tag.legendSvg"
          v-restore-styles
        />

        <span class="tw:truncate">{{
          tag.nameKey ? t(tag.nameKey) : tag.name
        }}</span>
      </UiButton>
    </template>
  </UiTooltip>
</template>

<style scoped>
.legend-symbol {
  display: flex;
  align-items: center;
  justify-content: center;
}

.hidden {
  opacity: 0;
}
</style>
