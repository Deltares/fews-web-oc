<template>
  <UiIcon
    v-if="showLoading"
    name="mdi-loading mdi-spin"
    :size="size"
    class="overlay-spinner"
    :style="{ color }"
  />
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { onMounted, ref } from 'vue'

interface Props {
  color?: string
  size?: string
  delay?: number
}

const props = withDefaults(defineProps<Props>(), {
  color: 'black',
  size: '48',
  delay: 500,
})

const showLoading = ref(false)

onMounted(() => {
  setTimeout(() => {
    showLoading.value = true
  }, props.delay)
})
</script>

<style scoped>
.overlay-spinner {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
}
</style>
