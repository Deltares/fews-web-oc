<template>
  <div v-if="panel" ref="root" class="dashboard-panel-actions">
    <PanelRowPart
      v-if="canOpenFullDisplay"
      part="fullDisplay"
      :entries="[
        {
          id: 'fullDisplay',
          name: fullDisplayLabel,
          icon: 'mdi-open-in-app',
          action: panel.openFullDisplay,
        },
      ]"
    >
      <UiIconButton
        icon="mdi-open-in-app"
        :label="fullDisplayLabel"
        :size="size"
        data-testid="dashboard-panel-full-display"
        @click="panel.openFullDisplay()"
      />
    </PanelRowPart>
    <UiIconButton
      :icon="isEnlarged ? 'mdi-window-restore' : 'mdi-window-maximize'"
      :label="label"
      :size="size"
      data-testid="dashboard-panel-enlarge"
      @click="panel.toggleEnlarged()"
    />
    <PanelRowMenu :size="size" />
  </div>
</template>

<script setup lang="ts">
/**
 * The buttons of a dashboard panel. Put it at the end of the toolbar of a
 * display; outside a dashboard it renders nothing.
 */
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onScopeDispose,
  useTemplateRef,
} from 'vue'
import { useI18n } from 'vue-i18n'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import type { UiButtonSize } from '@/components/ui/button/variants'
import { useDashboardPanel } from '@/services/useDashboardPanel'
import PanelRowMenu from './PanelRowMenu.vue'
import PanelRowPart from './PanelRowPart.vue'

interface Props {
  size?: UiButtonSize
  /**
   * The buttons the panel shows itself, in a corner, for a display that
   * shows none
   */
  corner?: boolean
}
const props = withDefaults(defineProps<Props>(), { size: 'md', corner: false })

const panel = useDashboardPanel()
// The panel shows no buttons of its own while a display shows them
if (panel && !props.corner) onScopeDispose(panel.registerActions())
const isEnlarged = computed(() => panel?.enlarged.value ?? false)
const canOpenFullDisplay = computed(
  () => panel?.canOpenFullDisplay.value ?? false,
)

// The buttons can move to another toolbar of the panel, as when an enlarged
// schematic has room for its chart next to it. The focus goes along to the
// same button there, instead of being lost with the button that is removed.
const root = useTemplateRef<HTMLElement>('root')
onBeforeUnmount(() => {
  const focused = document.activeElement
  if (!(focused instanceof HTMLElement) || !root.value?.contains(focused)) {
    return
  }
  const region = root.value.closest('[data-testid="dashboard-panel"]')
  const testId = focused.closest<HTMLElement>('[data-testid]')?.dataset.testid
  if (!region || !testId) return
  void nextTick(() => {
    region
      .querySelector<HTMLElement>(
        `.dashboard-panel-actions [data-testid="${testId}"]`,
      )
      ?.focus()
  })
})
// Outside a dashboard there is nothing to show or to translate
const t = panel ? useI18n().t : undefined
const label = computed(() => {
  if (!panel || !t) return ''
  const name = panel.name.value
  return isEnlarged.value
    ? t('dashboard.restorePanel', { name })
    : t('dashboard.enlargePanel', { name })
})
const fullDisplayLabel = computed(() =>
  panel && t ? t('dashboard.openFullDisplay', { name: panel.name.value }) : '',
)
</script>

<style scoped>
/* The buttons stay whole when the toolbar is too narrow for all of it */
.dashboard-panel-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: var(--ui-control-gap);
  margin-inline-start: auto;
}
</style>
