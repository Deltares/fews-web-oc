<template>
  <!-- The live region stays in the page, so the message is announced -->
  <Teleport to="body">
    <output class="shortcut-hints-status-region">
      <span
        v-if="shortcutHintsActive"
        class="shortcut-hints-status tw:block tw:px-3 tw:py-2 tw:text-sm"
        data-name="shortcut-hints-status"
      >
        {{ t('shortcuts.hintsShown') }}
      </span>
    </output>
  </Teleport>
</template>

<script setup lang="ts">
/** Tells that the shortcut hints are shown, and how to hide them. */
import { useI18n } from 'vue-i18n'
import { shortcutHintsActive } from '@/services/useShortcut/hints'

const { t } = useI18n()
</script>

<style scoped>
.shortcut-hints-status-region {
  display: block;
  position: fixed;
  z-index: 10000;
  bottom: 16px;
  left: 50%;
  translate: -50% 0;
}

.shortcut-hints-status {
  border-radius: var(--ui-radius-control, 4px);
  background: var(--ui-surface);
  color: var(--ui-on-surface);
  box-shadow: var(--ui-shadow-dialog);
}
</style>
