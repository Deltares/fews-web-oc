<template>
  <UiTooltip :text="text" side="top" :disabled="!isOverflowing">
    <template #activator="{ props }">
      <span
        ref="label"
        v-bind="props"
        class="ellipsis-overflow"
        @pointerenter="updateOverflow"
        @focusin="updateOverflow"
      >
        {{ text }}
      </span>
    </template>
  </UiTooltip>
</template>

<script setup lang="ts">
import { onMounted, ref, useTemplateRef, watch } from 'vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'

interface Props {
  text: string
}
const props = defineProps<Props>()

const label = useTemplateRef('label')
const isOverflowing = ref(false)

// Only show the tooltip when the text is cut off; checked before it opens
function updateOverflow() {
  const element = label.value
  isOverflowing.value = !!element && element.scrollWidth > element.clientWidth
}

onMounted(updateOverflow)
watch(() => props.text, updateOverflow, { flush: 'post' })
</script>

<style scoped>
.ellipsis-overflow {
  display: block;
  text-overflow: ellipsis ' [...]';
  white-space: nowrap;
  overflow: hidden;
}
</style>
