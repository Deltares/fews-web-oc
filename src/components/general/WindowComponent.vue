<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full" :class="{ fullscreen }">
    <div v-if="showToolBar" class="tw:@container tw:shrink-0">
      <UiToolbar class="weboc-pane-header tw:@max-lg:flex-wrap">
        <slot name="toolbar">
          <span class="tw:px-2">{{ props.title }}</span>
        </slot>
        <!-- Keeps the buttons at the end when the title is on its own row -->
        <div aria-hidden="true" class="tw:hidden tw:ms-auto tw:@max-lg:block" />
        <slot name="toolbar-append" v-bind:refs="$refs"></slot>
      </UiToolbar>
    </div>
    <div class="component-container">
      <slot></slot>
    </div>
  </div>
</template>

<script setup lang="ts">
/**
 * A window with a toolbar. Give the title in the toolbar slot the class
 * `windowTitleClasses`: in a narrow window it moves to a row of its own below
 * the buttons, where the name of the location can be read in full.
 */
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
</style>
