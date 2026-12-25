<template>
  <UiIconButton
    v-if="image.canCopy"
    icon="mdi-content-copy"
    :label="t('charts.image.copy')"
    :loading="image.busy === 'copy'"
    @click="image.copy()"
  />
  <UiIconButton
    icon="mdi-image-outline"
    :label="t('charts.image.save')"
    :loading="image.busy === 'save'"
    @click="image.save()"
  />
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import type { ChartImage } from '@/services/useChartImage'
import { useI18n } from 'vue-i18n'

defineProps<{ image: ChartImage }>()
const { t } = useI18n()
</script>
