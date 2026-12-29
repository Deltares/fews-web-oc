<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full" :class="{ fullscreen }">
    <div v-if="showToolBar" class="tw:@container tw:shrink-0">
      <UiToolbar
        ref="toolbar"
        class="weboc-pane-header tw:@max-lg:flex-wrap"
        :class="{
          'window-bar--low': isLow,
          'window-bar--with-line': isLow && line,
          'window-bar--one-row': isOneRow,
        }"
      >
        <slot name="toolbar">
          <span class="tw:px-2">{{ props.title }}</span>
        </slot>
        <div
          v-if="isLow"
          v-show="line"
          ref="lineSlot"
          class="window-bar__line"
          :style="line && { '--line-width': `${line.width}px` }"
        />
        <!-- Keeps the buttons at the end when the title is on its own row -->
        <div
          aria-hidden="true"
          class="window-bar__space tw:hidden tw:ms-auto tw:@max-lg:block"
        />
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
 *
 * In a low window the content can put a line in the toolbar, see
 * `useWindowBar`. It shares the row with the title when both fit, of which the
 * title gives way first. Else it has a row of its own below.
 */
import { computed, provide, ref, useTemplateRef } from 'vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { useLowLayout } from '@/services/useLowLayout'
import { useWindowBarRow, windowBarKey, type BarLine } from './windowBar'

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

const isLow = useLowLayout()
const lineSlot = useTemplateRef('lineSlot')
const line = ref<BarLine>()
provide(windowBarKey, { target: lineSlot, line })
const isOneRow = useWindowBarRow(useTemplateRef('toolbar'), line)
</script>

<style scoped>
.window-bar--low {
  min-height: min(var(--ui-toolbar-height), 2.75rem);
}

/* The line on a row of its own, from side to side */
.window-bar--with-line {
  flex-wrap: wrap;
  row-gap: 0;
}

.window-bar__line {
  order: 1;
  flex: 1 0 100%;
  min-width: 0;
  margin-inline: -4px;
  border-top: var(--ui-border-width) solid var(--ui-border);
  background-color: var(--ui-surface);
}

.window-bar--one-row {
  flex-wrap: nowrap;
}

.window-bar--one-row > .window-bar__space {
  display: none;
}

.window-bar--one-row > .window-bar__line {
  order: 0;
  flex: 1 1 var(--line-width);
  margin-inline: 0;
  border-top: none;
  background-color: transparent;
}

/* Next to the buttons, also in a narrow window: a row of its own costs too
   much height here */
.window-bar--with-line > :deep(.window-bar__title) {
  order: 0;
  flex: 1 1 0;
  min-width: 8rem;
  padding-bottom: 0;
}

.window-bar--with-line > :deep(.window-bar__title button) {
  flex-shrink: 1;
  min-width: 0;
}

/* The title gives way before the line does, to the first letters */
.window-bar--one-row > :deep(.window-bar__title) {
  flex: 0 1000000 auto;
}

.window-bar--one-row > :deep(.window-bar__title:empty) {
  display: none;
}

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
