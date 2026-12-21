<template>
  <Teleport to="#main-side-panel" defer>
    <aside
      v-bind="$attrs"
      class="tw:flex tw:flex-col tw:h-full tw:min-w-0 tw:overflow-hidden tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)"
      :style="{ width: mdAndDown ? '100vw' : cssLength(width) }"
      :aria-label="title"
    >
      <UiToolbar border class="weboc-pane-header">
        <template #prepend>
          <UiIconButton
            v-if="canGoBack"
            @click="emit('back')"
            size="sm"
            class="tw:ms-1"
            :label="t('sidePanel.back')"
            tooltip
            icon="mdi-arrow-left"
          />
          <div
            id="sidepanel-prepend-teleport-target"
            class="tw:empty:hidden"
          ></div>
        </template>
        <template #title>
          <h2
            class="tw:m-0 tw:truncate tw:text-base tw:font-medium"
            :title="title"
          >
            {{ title }}
          </h2>
        </template>
        <template #append>
          <UiTooltip
            type="description"
            side="bottom"
            :text="pinned ? t('sidePanel.unpinHint') : t('sidePanel.pinHint')"
          >
            <template #activator="{ props }">
              <UiIconButton
                v-bind="props"
                @click="emit('update:pinned', !pinned)"
                :active="pinned"
                class="tw:aria-pressed:text-(--ui-brand)"
                :label="pinned ? t('sidePanel.unpin') : t('sidePanel.pin')"
                :aria-pressed="pinned"
                size="sm"
                :icon="pinned ? 'mdi-pin' : 'mdi-pin-outline'"
              />
            </template>
          </UiTooltip>
          <UiIconButton
            v-if="!hasRail"
            @click="emit('close')"
            :label="t('common.close')"
            tooltip
            size="sm"
            icon="mdi-close"
          />
        </template>
      </UiToolbar>

      <slot></slot>
    </aside>
  </Teleport>
</template>

<script setup lang="ts">
import { UiTooltip } from '@/components/ui/tooltip'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { cssLength } from '@/components/ui/layout/length'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

import { useI18n } from 'vue-i18n'
import { useBreakpoints } from '@/services/useBreakpoints'

interface Props {
  width?: number | string
  title: string
  canGoBack?: boolean
  hasRail?: boolean
  pinned?: boolean
}
withDefaults(defineProps<Props>(), { width: 450 })

interface Emits {
  close: []
  back: []
  'update:pinned': [pinned: boolean]
}
const emit = defineEmits<Emits>()

const { t } = useI18n()
// Full width below 1024px: next to the 320px main drawer a side panel would
// leave too little room for the view
const { mdAndDown } = useBreakpoints()
</script>
