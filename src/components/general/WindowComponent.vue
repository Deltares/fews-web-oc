<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full" :class="{ fullscreen }">
    <UiToolbar v-if="showToolBar" class="toolbar weboc-pane-header">
      <slot name="toolbar">
        <span class="tw:px-2">{{ props.title }}</span>
      </slot>
      <slot name="toolbar-append" v-bind:refs="$refs"></slot>
    </UiToolbar>
    <div class="component-container">
      <slot></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'

interface Props {
  title?: string
  toolBar?: 'true' | 'false' | 'auto'
}

const props = withDefaults(defineProps<Props>(), {
  title: '',
  toolBar: 'true',
})

const showToolBar = computed(() => {
  // TODO: Add auto support
  return props.toolBar !== 'false'
})

const fullscreen = ref(false)
</script>

<style scoped>
.fullscreen {
  position: fixed;
  top: 0px;
  inset-inline-end: 0px;
  width: 100%;
  z-index: 9000;
  opacity: 0.99;
}

.component-container {
  display: flex;
  flex: 1 1 100%;
  flex-direction: column;
  height: calc(100% - 72px);
  min-height: 0;
  background-color: var(--ui-surface);
  color: var(--ui-on-surface);
}

.toolbar {
  flex-grow: 0;
}
</style>
