<template>
  <UiMenu>
    <UiMenuTrigger
      icon
      :aria-label="t('charts.image.moreActions', { title })"
      :title="t('charts.image.moreActions', { title })"
    >
      <UiIcon :name="image.busy ? 'mdi-timer-sand' : 'mdi-dots-horizontal'" />
    </UiMenuTrigger>
    <UiMenuContent>
      <UiMenuItem
        v-if="image.canCopy"
        value="copy"
        :disabled="!!image.busy"
        @select="image.copy()"
      >
        <UiIcon name="mdi-content-copy" />
        {{ t('charts.image.copy') }}
      </UiMenuItem>
      <UiMenuItem value="save" :disabled="!!image.busy" @select="image.save()">
        <UiIcon name="mdi-image-outline" />
        {{ t('charts.image.save') }}
      </UiMenuItem>
    </UiMenuContent>
  </UiMenu>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  UiMenu,
  UiMenuContent,
  UiMenuItem,
  UiMenuTrigger,
} from '@/components/ui/menu'
import type { ChartImage } from '@/services/useChartImage'
import { useI18n } from 'vue-i18n'

defineProps<{ image: ChartImage; title: string }>()
const { t } = useI18n()
</script>
