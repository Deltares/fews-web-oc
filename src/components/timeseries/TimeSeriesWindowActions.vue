<template>
  <UiIconButton
    v-if="canMaximize"
    size="sm"
    :label="maximized ? t('timeSeries.restore') : t('timeSeries.maximize')"
    :icon="maximized ? 'mdi-fullscreen-exit' : 'mdi-fullscreen'"
    @click="emit('toggleMaximize')"
  />
  <UiIconButton
    size="sm"
    icon="mdi-close"
    :label="t('timeSeries.close')"
    @click="emit('close')"
  />
</template>

<script setup lang="ts">
/** The buttons at the end of the toolbar of a window in `TimeSeriesSplit` */
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { useI18n } from 'vue-i18n'

defineProps<{ canMaximize: boolean; maximized: boolean }>()
const emit = defineEmits<{ toggleMaximize: []; close: [] }>()

const { t } = useI18n()
</script>
