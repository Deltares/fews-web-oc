<template>
  <div
    v-if="virtual"
    :ref="bindScroller"
    data-name="ui-tree-scroller"
    class="tw:relative tw:overflow-auto tw:overscroll-contain"
    :style="scrollerStyle"
  >
    <Tree
      v-bind="{ ...$attrs, ...treeProps }"
      :class="treeClasses"
      :style="{ height: `${size}px` }"
      @highlight="onHighlight"
    >
      <UiTreeNode
        v-for="row in virtualRows"
        :key="row.key"
        :ref="measure(row.index)"
        :item="visibleRows[row.index].item as UiTreeItem"
        flat
        :data-index="row.index"
        :style="rowStyle(row.start)"
      />
    </Tree>
  </div>
  <Tree v-else v-bind="{ ...$attrs, ...treeProps }" :class="treeClasses">
    <UiTreeNode v-for="item in items" :key="item.value" :item="item" />
  </Tree>
</template>

<script setup lang="ts">
/**
 * A tree of items to expand and select, in place of v-treeview and of nested
 * v-list-groups, like the topology or the filters. One tab stop; the arrow
 * keys move and expand, `*` expands the siblings, typing finds an item.
 *
 * Items with `to` or `href` are links: a press navigates, ctrl+click or a
 * middle click opens a new tab. `current` marks the item of the page and
 * expands its ancestors. With `checkable` the items get checkboxes; branches
 * show a mixed state. With `virtual` only the rows in view are rendered.
 */
import {
  computed,
  provide,
  ref,
  toRef,
  useSlots,
  watch,
  type StyleValue,
} from 'vue'
import { Tree, visibleTreeRows } from '@ui-sdk/vue/tree'
import UiTreeNode, { type UiTreeItemState } from './UiTreeNode'
import {
  findTreeItem,
  opensElsewhere,
  treeAncestors,
  treeClasses,
  treeContextKey,
  type UiTreeItem,
} from './tree'
import { cssLength, rowStyle, useVirtualizer } from '../virtual/useVirtualizer'
import { selectionValue } from '../list/listbox'
import { useUiRouter, type UiRouteLocation } from '../router'

defineOptions({ inheritAttrs: false })

const props = withDefaults(
  defineProps<{
    items: UiTreeItem[]
    /** How many items can be selected */
    mode?: 'none' | 'single' | 'multiple'
    /** `automatic`: moving the focus selects */
    activation?: 'automatic' | 'manual'
    /** Pressing a branch expands or collapses it */
    expandOnPress?: boolean
    checkable?: boolean
    /** What `checked` lists: `leaf` items, the top `trunk`, every `branch`, or `independent` items */
    checkStrategy?: 'leaf' | 'trunk' | 'branch' | 'independent'
    /** The value of the item of the current page */
    current?: string | null
    disabled?: boolean
    /** Loads the children of a branch with `children: []` the first time it expands: add them to `items` before the Promise resolves */
    loadChildren?: (
      value: string,
      details: { signal: AbortSignal },
    ) => void | Promise<unknown>
    /** Render only the rows in view */
    virtual?: boolean
    itemHeight?: number
    height?: number | string
    maxHeight?: number | string
  }>(),
  {
    mode: 'single',
    activation: undefined,
    expandOnPress: true,
    checkable: false,
    checkStrategy: undefined,
    current: undefined,
    disabled: false,
    loadChildren: undefined,
    virtual: false,
    itemHeight: 36,
    height: undefined,
    maxHeight: undefined,
  },
)

const value = defineModel<string | string[] | null>('value', { default: null })
const expanded = defineModel<string[]>('expanded', { default: () => [] })
const checked = defineModel<string[]>('checked', { default: () => [] })

// The item of the current page shows: its ancestors expand, also when the
// items, or the children of a lazy branch, arrive after `current`. Runs only
// when the path changes, so a branch the user collapsed stays collapsed.
watch(
  () =>
    props.current
      ? treeAncestors(props.items, props.current)?.join('\u0000')
      : undefined,
  (path) => {
    if (!path) return
    const missing = path
      .split('\u0000')
      .filter((ancestor) => !expanded.value.includes(ancestor))
    if (missing.length) expanded.value = [...expanded.value, ...missing]
  },
  { immediate: true },
)

const emit = defineEmits<{
  /** An item was pressed, or Enter pressed on it */
  action: [value: string, item: UiTreeItem]
}>()

defineSlots<{
  /** Before the label, in place of the icon */
  prepend?(props: { item: UiTreeItem; state: UiTreeItemState }): unknown
  /** The label */
  label?(props: { item: UiTreeItem; state: UiTreeItemState }): unknown
  /** After the label */
  append?(props: { item: UiTreeItem; state: UiTreeItemState }): unknown
}>()

const router = useUiRouter()

/** Without a router, a path still works as a plain link */
function plainHref(to: UiRouteLocation): string | undefined {
  return typeof to === 'string' ? to : to.path
}

function hrefOf(item: UiTreeItem): string | undefined {
  if (item.to !== undefined) {
    return router ? router.resolve(item.to).href : plainHref(item.to)
  }
  return item.href
}

provide(treeContextKey, {
  slots: useSlots(),
  checkable: toRef(props, 'checkable'),
  hrefOf,
})

function onAction(actionValue: string, { event }: { event?: Event }) {
  const item = findTreeItem(props.items, actionValue)
  if (!item) return
  emit('action', actionValue, item)
  if (item.disabled || opensElsewhere(event)) return
  if (item.to !== undefined && router) {
    event?.preventDefault()
    void router.push(item.to)
    return
  }
  // Enter on the item: a click on the link navigates by itself
  const href = hrefOf(item)
  if (href && !(event instanceof MouseEvent)) window.location.assign(href)
}

const treeProps = computed(() => ({
  'data-name': 'ui-tree',
  items: props.items,
  mode: props.mode,
  value:
    props.mode === 'multiple' ? selectionValue(value.value, true) : value.value,
  'onUpdate:value': (next: string | string[] | null) => (value.value = next),
  expanded: expanded.value,
  'onUpdate:expanded': (next: string[]) => (expanded.value = next),
  checkable: props.checkable,
  checked: props.checkable ? checked.value : undefined,
  'onUpdate:checked': (next: string[]) => (checked.value = next),
  checkStrategy: props.checkStrategy,
  activation: props.activation,
  expandOnPress: props.expandOnPress,
  current: props.current ?? undefined,
  disabled: props.disabled,
  loadChildren: props.loadChildren,
  onAction,
}))

// Virtualized: the rows that show, of which only those in view render
const visibleRows = computed(() =>
  props.virtual ? visibleTreeRows(props.items, expanded.value) : [],
)
const highlighted = ref(-1)

const {
  bindScroller,
  rows: virtualRows,
  size,
  measure,
  scrollToIndex,
} = useVirtualizer({
  count: () => visibleRows.value.length,
  estimate: () => props.itemHeight,
  key: (index) => visibleRows.value[index]?.item.value ?? String(index),
  keep: () => (highlighted.value >= 0 ? [highlighted.value] : []),
  deps: visibleRows,
})

function onHighlight(_value: string, details: { index: number }) {
  highlighted.value = details.index
  if (details.index >= 0) scrollToIndex(details.index)
}

const scrollerStyle = computed<StyleValue>(() => ({
  height: cssLength(props.height),
  maxHeight: cssLength(props.maxHeight),
}))

defineExpose({
  /** Scrolls a row of a virtualized tree into view */
  scrollToIndex,
})
</script>
