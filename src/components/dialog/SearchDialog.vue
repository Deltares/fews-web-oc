<template>
  <Dialog v-model:open="modelValue">
    <DialogBackdrop :class="dialogBackdropClasses" />
    <DialogContent
      :class="dialogContentClasses(mobile)"
      :style="contentStyle"
      :initial-focus="searchInputElement"
      :data-fullscreen="mobile ? '' : undefined"
      data-name="ui-dialog"
      class="search-dialog"
    >
      <DialogTitle class="tw:sr-only">{{
        t('search.dialog.title')
      }}</DialogTitle>
      <Command
        v-model:query="searchContext.search"
        v-model:value="highlightedId"
        :items="commandItems"
        :filter="false"
        :controller="command"
        class="search-dialog__command"
        @value-change="onHighlightChange"
        @action="onAction"
      >
        <UiToolbar class="tw:pe-2">
          <CommandInput
            ref="searchInput"
            :placeholder="searchPlaceholder"
            :aria-label="t('search.dialog.inputLabel')"
            class="search-dialog__input tw:ms-2"
            @keydown="onInputKeydown"
          />
          <UiIconButton
            icon="mdi-close"
            :label="t('common.close')"
            @click="modelValue = false"
          />
        </UiToolbar>
        <div class="search-dialog__mode-hint">
          <span :class="{ 'search-dialog__mode-hint-current': searchMode }">{{
            searchMode === 'location'
              ? t('search.dialog.searchingLocations')
              : searchMode === 'route'
                ? t('search.dialog.searchingRoutes')
                : t('search.dialog.allGroups')
          }}</span>

          <UiToggleGroup
            :model-value="searchMode ?? null"
            variant="text"
            size="sm"
            :aria-label="t('search.dialog.mode')"
            @update:model-value="onSearchModeChange"
          >
            <UiToggle
              value="location"
              :aria-label="t('search.dialog.onlyLocations')"
            >
              <kbd>{{ LOCATION_SEARCH_SHORTCUT }}</kbd>
              {{ t('search.dialog.locations') }}
            </UiToggle>
            <UiToggle value="route" :aria-label="t('search.dialog.onlyRoutes')">
              <kbd>{{ ROUTE_SEARCH_SHORTCUT }}</kbd>
              {{ t('search.dialog.routes') }}
            </UiToggle>
          </UiToggleGroup>

          <span v-if="searchMode">
            {{
              t('search.dialog.removePrefix', {
                key: searchModePrefixes[searchMode],
              })
            }}
          </span>
        </div>

        <UiDivider decorative />

        <div class="search-dialog__results">
          <!-- Measures --search-dialog-row-height, for the virtual list -->
          <div
            ref="rowHeightProbe"
            class="search-dialog__row-height-probe"
            aria-hidden="true"
          />
          <CommandList class="search-dialog__scroll-container">
            <UiVirtualList
              ref="virtualScroll"
              :items="visibleRows"
              :item-key="rowKey"
              :item-height="rowHeight"
              :list="false"
              class="search-dialog__virtual-scroll"
            >
              <template #default="{ item: row, index }">
                <div
                  v-if="row.kind === 'group'"
                  :key="row.id"
                  role="presentation"
                  class="search-dialog__row search-dialog__group-row"
                  :data-search-row-index="index"
                >
                  <div class="search-dialog__row-content">
                    <UiIcon
                      :name="
                        row.id === 'topology'
                          ? 'mdi-directions'
                          : 'mdi-map-marker'
                      "
                      :size="16"
                    />

                    <span class="search-dialog__group-title">
                      {{ row.label }}
                    </span>
                  </div>
                </div>

                <!-- //NOSONAR -->
                <CommandItem
                  v-else
                  :key="row.item.id"
                  v-slot="{ state }"
                  :value="row.item.id"
                  :label="row.item.label"
                  :index="row.index"
                  class="search-dialog__row"
                  :style="{ '--tree-depth': row.depth }"
                  :data-search-item-id="row.item.id"
                  :data-search-row-index="index"
                  @select="(event: Event) => onItemSelect(event, row.item)"
                >
                  <div class="search-dialog__row-content">
                    <div class="search-dialog__indent" aria-hidden="true" />

                    <!-- An option can't hold a button: the arrow keys expand
                         and collapse from the keyboard, onItemSelect handles
                         a click -->
                    <span
                      v-if="row.item.children?.length"
                      class="search-dialog__expand-button"
                      aria-hidden="true"
                    >
                      <UiIcon
                        :name="
                          isTreeItemExpanded(row.item)
                            ? 'mdi-chevron-down'
                            : 'mdi-chevron-right'
                        "
                        :size="18"
                      />
                    </span>

                    <span v-else class="search-dialog__expand-placeholder" />

                    <span class="search-dialog__icon">
                      <UiIcon
                        v-if="row.item.type === 'topology'"
                        :name="row.item.iconName"
                        :size="16"
                      />

                      <UiIcon
                        v-else-if="
                          row.item.type === 'location' && row.item.iconName
                        "
                        :name="toResourceIcon(row.item.iconName)"
                        :size="16"
                      />

                      <svg
                        v-else-if="row.item.type === 'location'"
                        class="search-dialog__location-marker"
                        viewBox="0 0 16 16"
                        width="10"
                        height="10"
                        aria-hidden="true"
                      >
                        <circle
                          cx="8"
                          cy="8"
                          r="7"
                          fill="#dfdfdf"
                          stroke="black"
                          stroke-width="2"
                        />
                      </svg>
                    </span>

                    <span class="search-dialog__content">
                      <span class="search-dialog__title">
                        <HighlightMatch
                          :value="row.item.label"
                          :query="searchQuery"
                        />
                        <span
                          v-if="
                            row.item.type === 'location' &&
                            showLocationId(row.item)
                          "
                          class="search-dialog__id-match"
                        >
                          {{ t('search.locationId') }}:
                          <HighlightMatch
                            :value="row.item.id"
                            :query="searchQuery"
                          />
                        </span>
                      </span>
                      <span
                        v-if="
                          row.item.type === 'topology' &&
                          !row.item.children?.length
                        "
                        class="search-dialog__route-path"
                      >
                        <span v-if="state.highlighted">
                          <kbd>Enter</kbd>
                          {{ t('search.dialog.open') }}
                        </span>

                        {{ routeForItem(row.item).fullPath }}
                      </span>

                      <span
                        v-if="state.highlighted"
                        class="search-dialog__item-hint"
                      >
                        <template v-if="row.item.children?.length">
                          <span v-if="isTreeItemExpanded(row.item)">
                            <kbd>←</kbd> {{ t('search.dialog.collapse') }}
                          </span>
                          <span v-else>
                            <kbd>→</kbd> {{ t('search.dialog.expand') }}
                          </span>
                        </template>
                        <template v-if="row.item.type === 'location'">
                          <span>
                            <kbd>Enter</kbd>
                            {{
                              isExclusivelySelected(row.item)
                                ? row.item.children?.length
                                  ? t('search.dialog.deselectSubtree')
                                  : t('search.dialog.deselectLocation')
                                : row.item.children?.length
                                  ? t('search.dialog.selectSubtree')
                                  : t('search.dialog.selectLocation')
                            }}
                          </span>

                          <span v-if="canUseAddLocationShortcut(row.item)">
                            <kbd>Shift</kbd>+<kbd>Enter</kbd>
                            {{
                              isLocationSelected(row.item)
                                ? t('search.dialog.removeLocation')
                                : t('search.dialog.addLocation')
                            }}
                          </span>
                        </template>
                      </span>
                    </span>
                  </div>
                </CommandItem>
              </template>
            </UiVirtualList>
          </CommandList>
        </div>

        <CommandEmpty class="tw:p-8 tw:text-center tw:text-(--ui-muted)">
          <UiIcon name="mdi-magnify-close" :size="40" class="tw:mb-2" />
          <div>{{ t('search.dialog.noResults') }}</div>
        </CommandEmpty>
      </Command>

      <UiDivider decorative />

      <div
        class="tw:flex tw:items-center tw:gap-4 tw:px-4 tw:py-2 tw:text-xs tw:text-(--ui-muted)"
      >
        <span>
          <kbd>↑</kbd>
          <kbd>↓</kbd>
          {{ t('search.dialog.navigate') }}
        </span>

        <span>
          <kbd>←</kbd>
          <kbd>→</kbd>
          {{ t('search.dialog.collapseOrExpand') }}
        </span>
        <span>
          <kbd>Esc</kbd>
          {{ t('search.dialog.clearThenClose') }}
        </span>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
import { withoutReportQuery } from '@/lib/router/reportQuery'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { refDebounced, useElementSize } from '@vueuse/core'
import { useSearchContext } from '@/stores/searchContext'
import type { SearchItem } from '@/stores/searchContext'
import { matchSearchTree } from '@/lib/search/tree'
import { useDefinedShortcut } from '@/services/useShortcut'
import HighlightMatch from '@/components/general/HighlightMatch.vue'
import { toResourceIcon } from '@/lib/icons'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useI18n } from 'vue-i18n'
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from '@ui-sdk/vue/dialog'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
  createCommandController,
  type CommandActionDetails,
  type CommandValueChangeDetails,
} from '@ui-sdk/vue/command'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import type { ToggleValue } from '@/components/ui/button/toggle'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiToolbar from '@/components/ui/toolbar/UiToolbar.vue'
import { UiVirtualList } from '@/components/ui/virtual'
import {
  dialogBackdropClasses,
  dialogContentClasses,
} from '@/components/ui/dialog/classes'

const modelValue = defineModel<boolean>({
  type: Boolean,
  required: true,
})

const router = useRouter()
const route = useRoute()

const { mobile } = useBreakpoints()
const searchContext = useSearchContext()
const command = createCommandController()
const searchInput = useTemplateRef<{ $el: HTMLInputElement }>('searchInput')
const virtualScroll = useTemplateRef<{
  scrollToIndex: (
    index: number,
    options?: { align?: 'start' | 'end' | 'auto' },
  ) => void
}>('virtualScroll')

const { t } = useI18n()

function searchInputElement(): HTMLInputElement | null {
  return searchInput.value?.$el ?? null
}

// Mod+K toggles the search, but the page shortcut that opens it pauses while
// this modal is open. This one belongs to the dialog and closes it.
useDefinedShortcut('search.close', () => (modelValue.value = false), {
  layer: searchInputElement,
})

// The rows are --search-dialog-row-height high, which follows the density.
// The virtual list gets the rendered height, also after a density change.
const DEFAULT_ROW_HEIGHT = 48
const rowHeightProbe = useTemplateRef<HTMLElement>('rowHeightProbe')
const { height: probeHeight } = useElementSize(rowHeightProbe, undefined, {
  box: 'border-box',
})
const rowHeight = computed(() =>
  probeHeight.value > 0 ? probeHeight.value : DEFAULT_ROW_HEIGHT,
)

// Fullscreen on phones, else 900px wide and 60% of the window high
const contentStyle = computed(() =>
  mobile.value ? undefined : { '--ui-dialog-width': '900px', height: '60vh' },
)

const LOCATION_SEARCH_SHORTCUT = '@' as const
const ROUTE_SEARCH_SHORTCUT = '#' as const

type SearchMode = 'location' | 'route'

const highlightedId = ref<string | null>(null)

const searchMode = computed<SearchMode | undefined>(() => {
  const firstCharacter = searchContext.search.charAt(0)
  if (firstCharacter === LOCATION_SEARCH_SHORTCUT) {
    return 'location'
  }
  if (firstCharacter === ROUTE_SEARCH_SHORTCUT) {
    return 'route'
  }
  return undefined
})

const searchModePrefixes: Record<SearchMode, string> = {
  location: LOCATION_SEARCH_SHORTCUT,
  route: ROUTE_SEARCH_SHORTCUT,
}

// Swaps the prefix in front of the search text, then returns to the field
function onSearchModeChange(value: ToggleValue): void {
  const mode = value === 'location' || value === 'route' ? value : undefined
  const text = searchMode.value
    ? searchContext.search.slice(1)
    : searchContext.search
  searchContext.search = mode ? `${searchModePrefixes[mode]}${text}` : text
  command.focus()
}

const searchPlaceholder = computed(() => {
  switch (searchMode.value) {
    case 'location':
      return t('search.dialog.placeholderLocations')
    case 'route':
      return t('search.dialog.placeholderRoutes')
    default:
      return t('search.dialog.placeholder', {
        locationKey: LOCATION_SEARCH_SHORTCUT,
        routeKey: ROUTE_SEARCH_SHORTCUT,
      })
  }
})

const debouncedSearch = refDebounced(
  computed(() => searchContext.search),
  100,
)

const searchQuery = computed(() => {
  const value = debouncedSearch.value.trim()
  return searchMode.value ? value.slice(1).trim() : value
})

const normalizedSearchQuery = computed(() => searchQuery.value.toLowerCase())

const treeMatches = computed(() => {
  let roots
  if (searchMode.value === 'location') {
    roots = searchContext.items.filter((item) => item.type === 'location')
  } else if (searchMode.value === 'route') {
    roots = searchContext.items.filter((item) => item.type === 'topology')
  } else {
    roots = searchContext.items
  }

  return matchSearchTree(roots, normalizedSearchQuery.value)
})

interface GroupRow {
  kind: 'group'
  id: 'topology' | 'location'
  label: string
}

interface TreeRow {
  kind: 'item'
  item: SearchItem
  depth: number
  index: number
}

type VisibleRow = GroupRow | TreeRow

function rowKey(row: VisibleRow): string {
  return row.kind === 'group' ? `group:${row.id}` : `item:${row.item.id}`
}

// The tree flattened to the expanded rows, for the virtual list. Command
// gets the same items, without the group rows, so its keyboard navigation
// reaches rows that aren't rendered.
const visibleRows = computed<VisibleRow[]>(() => {
  const rows: VisibleRow[] = []
  const query = normalizedSearchQuery.value
  const topologyRoots = treeMatches.value.matchedRoots.filter(
    (item) => item.type === 'topology',
  )
  const locationRoots = treeMatches.value.matchedRoots.filter(
    (item) => item.type === 'location',
  )
  appendGroup(rows, 'topology', t('search.dialog.routes'), topologyRoots, query)
  appendGroup(
    rows,
    'location',
    t('search.dialog.locations'),
    locationRoots,
    query,
  )
  let index = 0
  for (const row of rows) {
    if (row.kind === 'item') row.index = index++
  }
  return rows
})

function appendGroup(
  rows: VisibleRow[],
  id: 'topology' | 'location',
  label: string,
  roots: SearchItem[],
  query: string,
): void {
  if (!roots.length) return

  rows.push({
    kind: 'group',
    id,
    label,
  })

  for (const root of roots) {
    appendVisibleItem(rows, root, 0, query)
  }
}

function appendVisibleItem(
  rows: VisibleRow[],
  item: SearchItem,
  depth: number,
  query: string,
  ancestorMatches = false,
): void {
  const match = treeMatches.value.matches.get(item)
  const ownMatch = !query || match?.ownMatch === true

  // If an ancestor matched, everything below it is visible.
  // Otherwise, this item must either match or have a matching descendant.
  if (query && !ancestorMatches && !ownMatch && !match?.hasMatchingDescendant) {
    return
  }

  rows.push({
    kind: 'item',
    item,
    depth,
    index: -1,
  })

  if (!item.children?.length) {
    return
  }

  if (!openedTreeIds.value.has(item.id)) {
    return
  }

  // Once a node matches, don't filter anything below it.
  const includeAllChildren = ancestorMatches || ownMatch

  for (const child of item.children) {
    appendVisibleItem(rows, child, depth + 1, query, includeAllChildren)
  }
}

const treeRows = computed(() =>
  visibleRows.value.filter((row): row is TreeRow => row.kind === 'item'),
)

const searchResults = computed<SearchItem[]>(() =>
  treeRows.value.map((row) => row.item),
)

const commandItems = computed(() =>
  searchResults.value.map((item) => ({ value: item.id, label: item.label })),
)

const itemsById = computed(
  () => new Map(searchResults.value.map((item) => [item.id, item])),
)

const highlightedItem = computed(() =>
  highlightedId.value ? itemsById.value.get(highlightedId.value) : undefined,
)

const openedTreeIds = ref<Set<string>>(new Set())

function getDefaultOpenedIds(): Set<string> {
  return new Set(treeMatches.value.defaultOpenedIds)
}

function isTreeItemExpanded(item: SearchItem): boolean {
  return openedTreeIds.value.has(item.id)
}

function toggleTreeItem(item: SearchItem): void {
  const next = new Set(openedTreeIds.value)

  if (next.has(item.id)) {
    next.delete(item.id)
  } else {
    next.add(item.id)
  }

  openedTreeIds.value = next
}

// Names that more than one location has
const equalLocationNames = computed(() => {
  const ids = new Map<string, Set<string>>()
  const add = (items: SearchItem[]) => {
    for (const item of items) {
      if (item.type !== 'location') continue
      const other = ids.get(item.normalizedLabel)
      if (other) other.add(item.id)
      else ids.set(item.normalizedLabel, new Set([item.id]))
      add(item.children ?? [])
    }
  }
  add(searchContext.items)
  return new Set(
    [...ids].filter(([, set]) => set.size > 1).map(([name]) => name),
  )
})

function showLocationId(item: SearchItem): boolean {
  const query = normalizedSearchQuery.value

  if (item.type !== 'location') {
    return false
  }

  // Without the id, locations with the same name cannot be told apart
  if (equalLocationNames.value.has(item.normalizedLabel)) return true

  return (
    !!query &&
    item.normalizedId.includes(query) &&
    !item.normalizedLabel.includes(query)
  )
}

function isLocationSelected(item: SearchItem): boolean {
  if (item.type !== 'location') {
    return false
  }

  return getCurrentLocationIdSet().has(String(item.params.locationId))
}

function getCurrentLocationIds(): string[] {
  const currentLocationIds = route.params.locationIds

  if (Array.isArray(currentLocationIds)) {
    return currentLocationIds
  }

  return currentLocationIds?.split(',') ?? []
}

function getCurrentLocationIdSet(): Set<string> {
  return new Set(getCurrentLocationIds())
}

function collectLocationIds(item: SearchItem): string[] {
  const result: string[] = []

  const stack: SearchItem[] = [item]

  while (stack.length) {
    const current = stack.pop()!

    if (current.type === 'location') {
      result.push(String(current.params.locationId))
    }

    if (current.children?.length) {
      for (let i = current.children.length - 1; i >= 0; i--) {
        stack.push(current.children[i])
      }
    }
  }

  return result
}

function isExclusivelySelected(item: SearchItem): boolean {
  const locationIds = collectLocationIds(item)
  const currentLocationIds = getCurrentLocationIds()

  if (currentLocationIds.length !== locationIds.length) {
    return false
  }

  const current = new Set(currentLocationIds)

  return locationIds.every((id) => current.has(id))
}

function canUseAddLocationShortcut(item: SearchItem): boolean {
  const currentLocationIds = getCurrentLocationIds()

  return (
    currentLocationIds.length > 0 &&
    (!isLocationSelected(item) || currentLocationIds.length > 1)
  )
}
const routeFactories: Record<
  SearchItem['type'],
  (params: SearchItem['params']) => ReturnType<typeof router.resolve>
> = {
  user: (params) =>
    router.resolve({
      name: 'user',
      params: {
        id: params.id,
      },
    }),

  project: (params) =>
    router.resolve({
      name: 'project',
      params: {
        id: params.id,
      },
    }),

  document: (params) =>
    router.resolve({
      name: 'document',
      params: {
        id: params.id,
      },
    }),

  location: (params) =>
    route.params.topologyId !== undefined
      ? router.resolve({
          name: 'TopologySpatialDisplayWithLocation',
          params: {
            topologyId: route.params.topologyId,
            nodeId: route.params.nodeId,
            layerName: route.params.layerName,
            locationIds: params.locationId,
          },
          query: withoutReportQuery(route.query),
        })
      : router.resolve({
          name: 'SpatialDisplayWithLocation',
          params: {
            locationId: params.locationId,
          },
        }),

  topology: (params) =>
    router.resolve({
      name: 'TopologyDisplay',
      params: {
        topologyId: params.topologyId,
        nodeId: params.nodeId,
      },
    }),
}

function routeForItem(item: SearchItem) {
  return routeFactories[item.type](item.params)
}

function routeForLocationIds(locationIds: string[]) {
  if (route.params.topologyId !== undefined) {
    return router.resolve({
      name:
        locationIds.length > 0
          ? 'TopologySpatialDisplayWithLocation'
          : 'TopologySpatialDisplay',
      params: {
        topologyId: route.params.topologyId,
        nodeId: route.params.nodeId,
        layerName: route.params.layerName,
        ...(locationIds.length > 0
          ? {
              locationIds: locationIds.join(','),
            }
          : {}),
      },
      query: withoutReportQuery(route.query),
    })
  }

  return locationIds.length > 0
    ? router.resolve({
        name: 'SpatialDisplayWithLocation',
        params: {
          locationId: locationIds[0],
        },
      })
    : router.resolve({
        name: 'SpatialDisplay',
        params: {
          layerName: route.params.layerName,
        },
        query: withoutReportQuery(route.query),
      })
}

function selectLocation(item: SearchItem, addLocation: boolean): void {
  const locationIds = collectLocationIds(item)
  const currentLocationIds = getCurrentLocationIds()
  const current = new Set(currentLocationIds)

  let nextLocationIds: string[]

  const allSelected = locationIds.every((id) => current.has(id))

  if (!addLocation) {
    nextLocationIds = allSelected ? [] : locationIds
  } else if (allSelected) {
    const selected = new Set(locationIds)
    nextLocationIds = currentLocationIds.filter((id) => !selected.has(id))
  } else {
    nextLocationIds = [...new Set([...currentLocationIds, ...locationIds])]
  }

  router.push(routeForLocationIds(nextLocationIds))
}

// Enter and a click run the same action; Shift adds or removes a location
function onAction(value: string, { event }: CommandActionDetails): void {
  const item = itemsById.value.get(value)
  if (!item) return

  if (item.type === 'location') {
    const shiftKey =
      event instanceof MouseEvent || event instanceof KeyboardEvent
        ? event.shiftKey
        : false
    selectLocation(item, shiftKey)
  } else if (item.children?.length) {
    toggleTreeItem(item)
    return
  } else {
    router.push(routeForItem(item))
  }

  if (mobile.value) {
    close()
  }
}

function onItemSelect(event: Event, item: SearchItem): void {
  if (
    event.target instanceof Element &&
    event.target.closest('.search-dialog__expand-button')
  ) {
    event.preventDefault()
    toggleTreeItem(item)
  }
}

function close(): void {
  modelValue.value = false
}

// The arrow keys move the caret, unless they expand or collapse the
// highlighted item
function onInputKeydown(event: KeyboardEvent): void {
  const item = highlightedItem.value
  if (!item?.children?.length) return

  const expanded = isTreeItemExpanded(item)
  if (
    (event.key === 'ArrowRight' && !expanded) ||
    (event.key === 'ArrowLeft' && expanded)
  ) {
    event.preventDefault()
    toggleTreeItem(item)
  }
}

function onHighlightChange(
  _value: string | null,
  { index, reason }: CommandValueChangeDetails,
): void {
  if (reason === 'item-hover' || index < 0) return

  const row = treeRows.value[index]
  if (!row) return
  virtualScroll.value?.scrollToIndex(visibleRows.value.indexOf(row), {
    align: 'auto',
  })
}

watch(
  [searchQuery, searchMode],
  () => {
    openedTreeIds.value = getDefaultOpenedIds()
    highlightedId.value = searchResults.value[0]?.id ?? null
  },
  { immediate: true },
)

watch(modelValue, async (value) => {
  if (!value) return

  await nextTick()
  command.focus()
})
</script>

<style scoped>
.search-dialog {
  /* Room for two lines (a title and a route) in every density: 40px compact,
     48px comfortable, 56px touch */
  --search-dialog-row-height: calc(var(--ui-item-height) + 0.75rem);
}

/* As high as a control: 32px compact, 40px comfortable, 44px touch */
.search-dialog__command {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  min-height: 0;
}

.search-dialog__input {
  box-sizing: border-box;
  flex: 1 1 auto;
  min-width: 0;
  min-height: var(--ui-control-height);
  padding: 0 var(--ui-control-px);
  border: 0;
  outline: none;
  color: inherit;
  background: transparent;
  font: inherit;
}

.search-dialog__input::placeholder {
  color: var(--ui-muted);
}

.search-dialog__mode-hint {
  display: flex;
  flex-wrap: wrap;
  color: var(--ui-muted);
  font-size: 0.75rem;
  gap: 16px;
  align-items: center;
  min-height: 28px;
  padding: 0 16px 4px;
}

.search-dialog__mode-hint span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.search-dialog__mode-hint-current {
  color: var(--ui-active-text);
}

.search-dialog__results {
  position: relative;
  min-height: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
}

.search-dialog__row-height-probe {
  position: absolute;
  width: 0;
  height: var(--search-dialog-row-height);
  visibility: hidden;
  pointer-events: none;
}

.search-dialog__scroll-container {
  min-height: 0;
  flex: 1 1 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.search-dialog__virtual-scroll {
  min-height: 0;
  height: 0;
  flex: 1 1 0;
}

.search-dialog__row {
  box-sizing: border-box;
  min-height: var(--search-dialog-row-height);
  width: 100%;
  padding-inline: 8px;
  cursor: pointer;
}

.search-dialog__row[data-highlighted] {
  background-color: var(--ui-active);
}

.search-dialog__row-content {
  display: flex;
  align-items: center;
  min-height: var(--search-dialog-row-height);
  width: 100%;
}

.search-dialog__group-row {
  cursor: default;
}

.search-dialog__group-title {
  color: var(--ui-active-text);
  font-weight: 500;
}

.search-dialog__indent {
  flex: 0 0 calc(var(--tree-depth, 0) * 20px);
}

.search-dialog__expand-button {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 24px;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.search-dialog__expand-placeholder {
  flex: 0 0 24px;
  width: 24px;
}

.search-dialog__icon {
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 24px;
  width: 24px;
  margin-inline-end: 4px;
}

.search-dialog__content {
  display: block;
  min-width: 0;
  flex: 1;
}

.search-dialog__title {
  display: block;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-dialog__row[data-highlighted] .search-dialog__title {
  font-weight: 500;
}

.search-dialog__id-match {
  margin-inline-start: 8px;
  color: var(--ui-muted);
  font-size: 0.8em;
  font-style: italic;
}

.search-dialog__route-path {
  display: block;
  overflow: hidden;
  color: var(--ui-muted);
  font-size: 0.8em;
  font-style: italic;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.search-dialog__item-hint {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  color: var(--ui-muted);
  font-size: 0.8em;
}

.search-dialog__item-hint span {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.search-dialog__location-marker {
  flex-shrink: 0;
}
</style>
