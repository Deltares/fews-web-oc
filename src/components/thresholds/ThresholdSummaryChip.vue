<template>
  <UiIcon v-if="icon" :name="toResourceIcon(icon)" :size="12" />
  <UiChip
    v-if="count"
    class="tw:ms-1 tw:px-2 threshold-count"
    variant="filled"
    :color
  >
    {{ count }}
  </UiChip>
</template>

<script lang="ts" setup>
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { toResourceIcon } from '@/lib/icons'

interface Props {
  icon?: string
  count?: number
  color?: string
}

withDefaults(defineProps<Props>(), {
  color: '#00BBF0',
})
</script>

<style scoped>
.threshold-count {
  min-width: 4.3ch;
  justify-content: center;
}
</style>
