<template>
  <Teleport to="#main-side-panel" defer>
    <div
      v-bind="$attrs"
      class="tw:flex tw:flex-col tw:h-full"
      :style="mdAndDown ? 'width: 100vw;' : 'width: 450px;'"
      aria-label="Side panel"
    >
      <UiToolbar class="weboc-pane-header">
        <UiButton
          v-if="canGoBack"
          @click="emit('back')"
          size="sm"
          class="tw:ms-1"
          aria-label="Back"
          prepend-icon="mdi-arrow-left"
        />
        <div id="sidepanel-prepend-teleport-target"></div>
        <span class="tw:w-full" :class="canGoBack ? 'tw:ps-2' : 'tw:ps-4'">
          {{ title }}
        </span>
        <template #append>
          <UiTooltip
            type="description"
            side="bottom"
            :text="pinned ? t('sidePanel.unpinHint') : t('sidePanel.pinHint')"
          >
            <template #activator="{ props }">
              <UiButton
                v-bind="props"
                @click="emit('update:pinned', !pinned)"
                :active="pinned"
                :aria-label="pinned ? t('sidePanel.unpin') : t('sidePanel.pin')"
                :aria-pressed="pinned"
                size="sm"
              >
                <UiIcon
                  :style="{ color: pinned ? 'var(--ui-brand)' : undefined }"
                  :name="pinned ? 'mdi-pin' : 'mdi-pin-outline'"
                  size="1.25em"
                />
              </UiButton>
            </template>
          </UiTooltip>
          <UiButton
            v-if="mdAndDown"
            @click="emit('close')"
            aria-label="Close"
            size="sm"
          >
            <UiIcon name="mdi-close" size="1.25em" />
          </UiButton>
        </template>
      </UiToolbar>

      <!-- Main slot -->
      <slot></slot>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { UiTooltip } from '@/components/ui/tooltip'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useI18n } from 'vue-i18n'
import { useBreakpoints } from '@/services/useBreakpoints'

interface Props {
  title: string
  canGoBack?: boolean
  pinned?: boolean
}
defineProps<Props>()

interface Emits {
  close: []
  back: []
  'update:pinned': [pinned: boolean]
}
const emit = defineEmits<Emits>()

const { t } = useI18n()
// Full width below 1024px: next to the 320px main drawer a 450px panel
// would leave too little room for the view
const { mdAndDown } = useBreakpoints()
</script>
