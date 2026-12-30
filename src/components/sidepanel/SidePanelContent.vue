<template>
  <Teleport to="#main-side-panel" defer>
    <aside
      ref="aside"
      tabindex="-1"
      @keydown.esc="onEscape"
      v-bind="$attrs"
      class="tw:flex tw:flex-col tw:h-full tw:w-full tw:min-w-0 tw:overflow-hidden tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:text-(length:--ui-font-size)"
      :aria-label="title"
    >
      <UiToolbar border class="weboc-pane-header">
        <template #prepend>
          <UiIconButton
            v-if="canGoBack"
            @click="emit('back')"
            size="bar"
            class="tw:ms-1"
            :label="t('sidePanel.back')"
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
            <template #activator="{ props: activatorProps }">
              <UiIconButton
                :tooltip="false"
                v-bind="activatorProps"
                @click="emit('update:pinned', !pinned)"
                :active="pinned"
                class="tw:aria-pressed:text-(--ui-brand)"
                :label="pinned ? t('sidePanel.unpin') : t('sidePanel.pin')"
                :aria-pressed="pinned"
                size="bar"
                :icon="pinned ? 'mdi-pin' : 'mdi-pin-outline'"
              />
            </template>
          </UiTooltip>
          <UiIconButton
            v-if="!hasRail"
            @click="emit('close')"
            :label="t('common.close')"
            size="bar"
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
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

import { useI18n } from 'vue-i18n'
import {
  inject,
  nextTick,
  onMounted,
  onUnmounted,
  useTemplateRef,
  watch,
} from 'vue'
import { openSidePanelKey, type OpenSidePanelSpace } from './openSidePanel'

interface Props {
  /** In px, until the user resizes the side panel */
  width?: number
  title: string
  canGoBack?: boolean
  hasRail?: boolean
  pinned?: boolean
}
const props = withDefaults(defineProps<Props>(), { width: 450 })

interface Emits {
  close: []
  back: []
  /** Escape that nothing inside the panel has used */
  escape: []
  'update:pinned': [pinned: boolean]
}
const emit = defineEmits<Emits>()

const { t } = useI18n()

const aside = useTemplateRef('aside')

function onEscape(event: KeyboardEvent) {
  if (!event.defaultPrevented) emit('escape')
}

defineExpose({
  async focus() {
    // The panel is teleported after it is mounted
    await nextTick()
    aside.value?.focus()
  },
})

// The layout makes room while a panel is open. A next panel can open before
// this one is gone, so only take back what is still ours.
const openPanel = inject(openSidePanelKey, undefined)
let space: OpenSidePanelSpace | undefined
function requestSpace() {
  if (!openPanel) return
  space = { defaultWidth: props.width }
  openPanel.value = space
}
onMounted(requestSpace)
watch(() => props.width, requestSpace)
onUnmounted(() => {
  if (openPanel && openPanel.value === space) openPanel.value = null
})
</script>
