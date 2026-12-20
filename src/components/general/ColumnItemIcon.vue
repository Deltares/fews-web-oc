<template>
  <span class="tw:relative tw:inline-flex tw:items-center tw:justify-center">
    <UiBadge :show="thresholdCount > 0" :content="thresholdCount" color="info">
      <UiIcon :name="icon" size="1.5em" />
    </UiBadge>
    <!-- The badge mark is hidden from screen readers; announce the count -->
    <span v-if="thresholdCount > 0" role="status" class="tw:sr-only">{{
      thresholdCount
    }}</span>
  </span>
</template>

<script setup lang="ts">
import UiBadge from '@/components/ui/badge/UiBadge.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { toCharacterIcon } from '@/lib/icons'
import type { ColumnItem } from '@/components/general/ColumnItem'
import { computed } from 'vue'

interface Props {
  item: ColumnItem
  leaf?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  leaf: false,
})

const thresholdCount = computed(() => props.item.thresholdCount ?? 0)

const icon = computed(
  () =>
    props.item.icon ??
    toCharacterIcon(
      props.item.name,
      props.leaf ? undefined : '-circle-outline',
    ),
)
</script>
