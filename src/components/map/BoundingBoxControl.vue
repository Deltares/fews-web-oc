<template>
  <ControlChip
    :aria-label="t('wms.boundingBoxControl')"
    class="tw:ps-(--ui-control-px)"
  >
    <UiIcon name="mdi-selection-drag" class="tw:me-(--ui-control-gap)" />
    <DrawBoundingBoxControl v-if="isActive" v-model="boundingBox" />

    <output
      class="tw:text-(--ui-muted)"
      :aria-label="t('wms.selectedBoundingBox')"
    >
      {{ boundingBoxString }}
    </output>

    <UiIconButton
      icon="mdi-close"
      :label="t('common.close')"
      :disabled="boundingBox === null"
      class="tw:ms-(--ui-control-gap)"
      @click="onFinish"
    />
  </ControlChip>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { BoundingBox, boundingBoxToString } from '@/services/useBoundingBox'
import DrawBoundingBoxControl from '@/components/map/DrawBoundingBoxControl.vue'
import ControlChip from '@/components/wms/ControlChip.vue'

const boundingBox = defineModel<BoundingBox | null>('boundingBox', {
  default: null,
})
const isActive = defineModel<boolean>('active', { default: false })

const emit = defineEmits(['finish'])

const { t } = useI18n()

const boundingBoxString = computed(() =>
  boundingBox.value ? boundingBoxToString(boundingBox.value) : '—',
)

function onFinish(): void {
  isActive.value = false
  emit('finish')
}
</script>
