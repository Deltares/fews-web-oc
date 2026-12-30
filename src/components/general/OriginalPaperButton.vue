<template>
  <PanelRowPart
    v-if="setting && !setting.disabled"
    part="paper"
    :entries="[
      {
        id: 'paper',
        name: t('documents.originalPaper'),
        icon: ICON,
        isOn: isOriginal,
        action: toggle,
      },
    ]"
  >
    <UiIconButton
      v-if="compact"
      v-bind="$attrs"
      :icon="ICON"
      :label="t('documents.originalPaper')"
      :size="size"
      :active="isOriginal"
      :aria-pressed="isOriginal"
      @click="toggle"
    />
    <UiButton
      v-else
      v-bind="$attrs"
      :prepend-icon="ICON"
      :size="size"
      :active="isOriginal"
      :aria-pressed="isOriginal"
      @click="toggle"
    >
      {{ t('documents.originalPaper') }}
    </UiButton>
  </PanelRowPart>
</template>

<script setup lang="ts">
/**
 * Shows white documents as they are in the dark theme, instead of dimmed. For
 * the toolbar of a document that can be dimmed, see `useDocumentPaper`. It is
 * the `ui.dimDocuments` user setting, so it is for all documents.
 */
import PanelRowPart from '@/components/dashboard/PanelRowPart.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import type { UiButtonSize } from '@/components/ui/button/variants'
import { DIM_DOCUMENTS_SETTING_ID } from '@/services/useDocumentPaper/userSettings'
import { useUserSettingsStore } from '@/stores/userSettings'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

defineOptions({ inheritAttrs: false })

const ICON = 'mdi-brightness-7'

interface Props {
  /** Only the icon, for a toolbar with little room */
  compact?: boolean
  size?: UiButtonSize
}
withDefaults(defineProps<Props>(), { compact: false, size: 'md' })

const { t } = useI18n()
const userSettings = useUserSettingsStore()

const setting = computed(() => {
  const item = userSettings.get(DIM_DOCUMENTS_SETTING_ID)
  return item?.type === 'boolean' ? item : undefined
})
const isOriginal = computed(() => setting.value?.value === false)

function toggle() {
  if (!setting.value) return
  userSettings.add({ ...setting.value, value: isOriginal.value })
}
</script>
