<template>
  <div class="tw:flex tw:flex-col tw:h-full tw:w-full" :class="{ fullscreen }">
    <div v-if="showToolBar" class="tw:@container tw:shrink-0">
      <UiToolbar
        ref="toolbar"
        class="weboc-pane-header window-bar tw:@max-lg:flex-wrap"
        :class="[
          wrappingBarClasses,
          {
            'window-bar--low': isLow,
            'window-bar--one-row': isOneRow,
            'window-bar--title-beside': isTitleBeside,
          },
        ]"
      >
        <slot name="toolbar">
          <span class="tw:px-2">{{ props.title }}</span>
        </slot>
        <div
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
 * `windowTitleClasses`, and its text the attribute `data-title-text`: in a
 * narrow window without enough room for it next to the buttons, it moves to a
 * row of its own below them.
 *
 * In a low window the content can put a line in the toolbar, see
 * `useWindowBar`, when both fit: the title gives way first. Else the line stays
 * in the content, on a row of its own.
 *
 * In a dashboard panel all is on one row, see `usePanelRow`.
 */
import { computed, provide, ref, useTemplateRef } from 'vue'
import { wrappingBarClasses } from '@/components/ui/button/variants'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { useLowLayout } from '@/services/useLowLayout'
import { providePanelRow } from '@/services/usePanelRow'
import {
  useIsTitleBeside,
  useWindowBarRoom,
  windowBarKey,
  type BarLine,
} from './windowBar'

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

const toolbar = useTemplateRef('toolbar')
providePanelRow(toolbar)

const isLow = useLowLayout()
const isTitleBeside = useIsTitleBeside(toolbar)
const lineSlot = useTemplateRef('lineSlot')
const line = ref<BarLine>()
const room = useWindowBarRoom(toolbar, line)
const isOneRow = computed(() => isLow.value && room.value !== undefined)
const target = computed(() => (isOneRow.value ? lineSlot.value : null))
provide(windowBarKey, { isOpen: isLow, target, room, line })
</script>

<style scoped>
/* Buttons that are higher for touch take the room between the rows, and that
   below the title, so the bar does not get higher. They count as wide as small
   ones, so it gets no extra row, and take the room that is left */
.window-bar {
  --higher: calc(var(--ui-control-height-bar) - var(--ui-control-height-sm));
  row-gap: max(0px, calc(var(--ui-control-gap) - var(--higher)));
}

.window-bar > :deep([data-name='ui-icon-button']) {
  margin-block: min(0px, calc((var(--ui-control-gap) - var(--higher)) / 2));
}

/* A title that is a button is cut off when it does not fit */
.window-bar > :deep(.window-bar__title button) {
  flex-shrink: 1;
  min-width: 0;
}

.window-bar--low {
  min-height: min(var(--ui-toolbar-height), 2.75rem);
}

.window-bar--one-row {
  --ui-bar-button-basis: var(--ui-control-height-bar);
  flex-wrap: nowrap;
}

/* After the title and before the line */
.window-bar--one-row > :deep([data-name='ui-icon-button']) {
  flex-shrink: 1000;
}

.window-bar--one-row > .window-bar__space {
  display: none;
}

/* Not with v-show, which is later than the line that moves here: what has the
   focus in it has to be visible to keep that */
.window-bar__line {
  display: none;
  flex: 1 1 var(--line-width);
  min-width: 0;
}

.window-bar--one-row > .window-bar__line {
  display: block;
}

/* Next to the buttons, also in a narrow window: a row of its own costs too
   much height here */
.window-bar--low > :deep(.window-bar__title) {
  order: 0;
  flex: 1 1 0;
  min-width: 8rem;
  padding-bottom: 0;
}

.window-bar--title-beside:not(.window-bar--low, [data-panel-row])
  > :deep(.window-bar__title) {
  order: 0;
  flex: 1 1 0;
  padding-bottom: 0;
}

/* In a dashboard panel, where the row of the toolbar has a menu */
[data-panel-row] > :deep(.window-bar__title) {
  order: 0;
  flex: 0 1 auto;
  padding-bottom: 0;
}

[data-panel-row]:not(.window-bar--one-row) > .window-bar__space {
  display: block;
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
