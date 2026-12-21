<template>
  <UiIcon :name="icon" size="1.5em" class="select-icon" :class="{ active }" />
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
interface Props {
  active: boolean
  icon?: string
}

withDefaults(defineProps<Props>(), {
  icon: 'mdi-chevron-down',
})
</script>

<style scoped>
.select-icon {
  transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.select-icon.active {
  transform: rotate(180deg);
}
</style>
