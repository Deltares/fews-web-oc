<template>
  <div v-if="showDivider" class="tw:px-2 tw:py-1">
    <UiDivider decorative />
  </div>
  <UiListItem
    v-else-if="item.children?.length"
    :style="indent"
    class="tree-menu__row"
    :aria-expanded="open ? 'true' : 'false'"
    @click="emit('toggle')"
  >
    <template #prepend>
      <ColumnItemIcon :item="item" />
    </template>
    <span class="tree-menu__title">{{ item.name }}</span>
    <template #append>
      <ThresholdCount :count="item.thresholdCount" />
      <UiIcon v-if="item.appendIcon" :name="item.appendIcon" size="1.5em" />
      <UiIcon
        :name="open ? 'mdi-chevron-up' : 'mdi-chevron-down'"
        size="1.5em"
      />
    </template>
  </UiListItem>
  <UiListItem
    v-else-if="item.href"
    :href="item.href"
    target="_blank"
    :style="indent"
    class="tree-menu__row tree-menu--list-item"
  >
    <template #prepend>
      <ColumnItemIcon :item="item" leaf />
    </template>
    <span class="tree-menu__title">{{ item.name }}</span>
    <template #append>
      <ThresholdCount :count="item.thresholdCount" />
      <UiIcon name="mdi-open-in-new" size="1em" />
    </template>
  </UiListItem>
  <UiListItem
    v-else
    :to="item.to"
    :active="isActive"
    :style="indent"
    class="tree-menu__row tree-menu--list-item"
    :class="{ 'tree-menu--active': isActive }"
    :data-tree-menu-active="isActive ? '' : undefined"
  >
    <template #prepend>
      <ColumnItemIcon :item="item" leaf />
    </template>
    <span class="tree-menu__title">{{ item.name }}</span>
    <template #append>
      <ThresholdCount :count="item.thresholdCount" />
      <UiIcon v-if="item.appendIcon" :name="item.appendIcon" size="1em" />
    </template>
  </UiListItem>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiListItem } from '@/components/ui/list'
import { computed } from 'vue'
import ThresholdCount from './ThresholdCount.vue'
import ColumnItemIcon from '@/components/general/ColumnItemIcon.vue'
import type { ColumnItem } from './ColumnItem.js'

interface Props {
  item: ColumnItem
  depth: number
  active?: string
  open?: boolean
  showDivider?: boolean
}
const props = withDefaults(defineProps<Props>(), {
  active: '',
  open: false,
  showDivider: false,
})

const emit = defineEmits<{ toggle: [] }>()

const isActive = computed(() => props.active === props.item.id)

// Expose the indent as a CSS variable, so rail mode can drop it.
const indent = computed(() => ({
  '--tree-menu-indent': `${props.depth * 16}px`,
}))
</script>

<style>
/* Not scoped: the classes are on the link or button inside UiListItem */
.tree-menu__row {
  --ui-list-indent: var(--tree-menu-indent, 0px);
  transition-duration: 0.2s;
  transition-property: padding-inline-start;
  transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
}

.tree-menu__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.tree-menu--list-item {
  margin-inline-start: 2px;
  border-inline-start: 2px solid var(--ui-border);
  border-start-start-radius: 0;
  border-end-start-radius: 0;
}

/* In a rail the icons are in line with those of the other rail buttons. The
   offset also applies while expanded, so they stay in place. */
[data-rail] .weboc-treemenu .tree-menu__row {
  --tree-menu-rail-offset: calc(
    var(--ui-rail-icon-center) - 0.75em - var(--ui-control-px)
  );
  --ui-list-indent: calc(
    var(--tree-menu-indent, 0px) + var(--tree-menu-rail-offset)
  );
}

/* Minus the margin and the guide line */
[data-rail] .weboc-treemenu .tree-menu--list-item {
  --tree-menu-rail-offset: calc(
    var(--ui-rail-icon-center) - 0.75em - var(--ui-control-px) - 4px
  );
}

/* The collapsed rail only shows the icons; the titles still name them */
[data-rail]:not([data-expanded]) .weboc-treemenu .tree-menu__row {
  --ui-list-indent: var(--tree-menu-rail-offset);
}

[data-rail]:not([data-expanded]) .weboc-treemenu .tree-menu__title {
  position: absolute;
  width: 1px;
  height: 1px;
  clip-path: inset(50%);
}
</style>
