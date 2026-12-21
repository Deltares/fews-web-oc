<template>
  <div class="loading-overlay" :style="style">
    <UiSkeleton class="tw:h-full" type="image" height="100%" />
  </div>
</template>

<script setup lang="ts">
import UiSkeleton from '@/components/ui/skeleton/UiSkeleton.vue'
import { computed } from 'vue'

interface Props {
  offsets?: {
    top?: number
    right?: number
    bottom?: number
    left?: number
  }
}

const props = defineProps<Props>()

const style = computed(() => ({
  paddingTop: props.offsets?.top ? `${props.offsets.top}px` : undefined,
  paddingRight: props.offsets?.right ? `${props.offsets.right}px` : undefined,
  paddingBottom: props.offsets?.bottom
    ? `${props.offsets.bottom}px`
    : undefined,
  paddingLeft: props.offsets?.left ? `${props.offsets.left}px` : undefined,
}))
</script>

<style scoped>
.loading-overlay {
  width: 100%;
  height: 100%;
}
</style>
