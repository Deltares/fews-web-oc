<template>
  <UiToggleGroup
    ref="scopeToggles"
    v-model="scope"
    mandatory
    size="sm"
    :aria-label="t('thresholds.scope')"
    class="tw:shrink-0 tw:self-start tw:m-2"
  >
    <UiToggle value="node">{{ t('thresholds.thisNode') }}</UiToggle>
    <UiToggle value="all">{{ t('thresholds.allNodes') }}</UiToggle>
  </UiToggleGroup>

  <template v-if="scope === 'all'">
    <!-- The levels are chosen at "This node", but the map has them still -->
    <div
      v-if="store.isMapFiltered"
      class="tw:flex tw:shrink-0 tw:items-center tw:gap-2 tw:px-3 tw:pb-2"
    >
      <span class="tw:min-w-0">{{
        t('mapFilters.mapFiltered', { level: selectedLevelText })
      }}</span>
      <UiButton
        size="sm"
        variant="outlined"
        :aria-label="t('mapFilters.clearLevel')"
        @click="clearLevels"
      >
        {{ t('mapFilters.clear') }}
      </UiButton>
    </div>
    <ThresholdsNotice
      v-if="allNodes.status !== 'ready'"
      :text="
        allNodes.status === 'loading'
          ? t('thresholds.loading')
          : t('thresholds.notAvailable')
      "
      :retry="allNodes.status === 'failed'"
      :busy="allNodes.retrying"
      @retry="allNodes.retry()"
    />
    <template v-else>
      <ThresholdsNotice
        v-if="allNodes.stale"
        :text="notUpdated(allNodes.checkedAt)"
        retry
        :busy="allNodes.retrying"
        @retry="allNodes.retry()"
      />
      <div class="tw:flex-1 tw:min-h-0 tw:overflow-auto">
        <ThresholdNodesTree
          v-if="allTree.nodes.length"
          :nodes="allTree.nodes"
          :label="t('thresholds.allNodes')"
          @open="openNode"
        />
        <p v-else-if="!allTree.unlisted" class="tw:m-0 tw:px-3 tw:py-2">
          {{ t('thresholds.noCrossingsInNodes') }}
        </p>
        <p v-if="allTree.unlisted" class="tw:m-0 tw:px-3 tw:py-2 tw:text-muted">
          {{ t('thresholds.unlistedNodes', allTree.unlisted) }}
        </p>
        <p
          v-if="allTree.nodes.length"
          class="tw:m-0 tw:px-3 tw:py-2 tw:text-sm tw:text-muted"
        >
          {{ t('thresholds.noTotal') }}
        </p>
      </div>
      <div :class="footerClasses">
        {{ t('thresholds.allNodes') }} ·
        {{ checked(allNodes.checkedAt) }}
      </div>
    </template>
  </template>

  <ThresholdsNotice
    v-else-if="request.status === 'idle'"
    :text="t('thresholds.noNode')"
  />

  <ThresholdsNotice
    v-else-if="request.status !== 'ready'"
    :text="
      request.status === 'loading'
        ? t('thresholds.loading')
        : t('thresholds.notAvailable')
    "
    :retry="request.status === 'failed'"
    :busy="request.retrying"
    @retry="request.retry()"
  />

  <template v-else>
    <ThresholdsNotice
      v-if="request.stale"
      :text="notUpdated(request.checkedAt)"
      retry
      :busy="request.retrying"
      @retry="request.retry()"
    />

    <output v-if="store.kind === 'unknown'" class="tw:block tw:px-3 tw:py-2">
      {{ t('thresholds.notAvailable') }}
    </output>

    <div
      v-else-if="store.kind === 'noLevels'"
      class="tw:flex-1 tw:min-h-0 tw:overflow-auto"
    >
      <p class="tw:m-0 tw:px-3 tw:py-2">{{ t('thresholds.noOwnLevels') }}</p>
      <ThresholdsNotice
        v-if="allNodes.status !== 'ready'"
        :text="
          allNodes.status === 'loading'
            ? t('thresholds.belowLoading')
            : t('thresholds.belowNotAvailable')
        "
        :retry="allNodes.status === 'failed'"
        :busy="allNodes.retrying"
        @retry="allNodes.retry()"
      />
      <template v-else>
        <ThresholdsNotice
          v-if="allNodes.stale"
          :text="notUpdated(allNodes.checkedAt)"
          retry
          :busy="allNodes.retrying"
          @retry="allNodes.retry()"
        />
        <template v-if="belowNodes.length">
          <h3 class="tw:m-0 tw:px-3 tw:py-1 tw:text-sm tw:font-medium">
            {{ t('thresholds.crossingsBelow') }}
          </h3>
          <ThresholdNodesTree
            :nodes="belowNodes"
            :label="t('thresholds.crossingsBelow')"
            @open="openNode"
          />
        </template>
        <p v-else-if="unlistedCount" class="tw:m-0 tw:px-3 tw:py-2">
          {{ t('thresholds.countedElsewhere', unlistedCount) }}
        </p>
      </template>
    </div>

    <template v-else>
      <UiChipGroup
        v-if="store.warningLevels.length"
        v-model="store.selectedWarningLevelIds"
        :aria-label="t('thresholds.warningSeverityLevels')"
        class="tw:px-2 tw:pb-2 tw:flex tw:flex-wrap tw:flex-none tw:gap-1!"
        multiple
        column
      >
        <!-- The separator wraps together with the level after it -->
        <div
          v-for="(level, index) in store.warningLevels"
          :key="level.id"
          class="tw:flex tw:items-center tw:gap-1 tw:min-w-0 tw:max-w-full"
        >
          <div
            v-if="showSeverityZeroSeparator(index)"
            class="tw:my-1 severity-zero-separator tw:h-6"
            aria-hidden="true"
          ></div>
          <!-- "2 · 6 loc.": a level can be named with a number -->
          <UiChip
            :value="level.id"
            square
            class="tw:max-w-full tw:px-2!"
            :aria-label="levelLabel(level)"
            :title="levelTitle(level)"
          >
            <ThresholdLevelMark :icon="level.icon" />
            <span class="tw:min-w-0 tw:truncate">{{ levelName(level) }}</span>
            <span aria-hidden="true">·</span>
            <!-- The unit is drawn by CSS: it is short for what the name says in
                 full, so the name holds all the text of the button -->
            <span
              class="level-count tw:shrink-0"
              :data-unit="t('thresholds.levelUnit', level.locationCount ?? 2)"
              >{{ level.locationCount ?? '–' }}</span
            >
          </UiChip>
        </div>
      </UiChipGroup>
      <p
        v-if="store.selectedWarningLevelIds.length"
        class="tw:m-0 tw:px-3 tw:pb-1 tw:text-sm tw:text-muted"
      >
        {{ t('thresholds.filterNote') }}
      </p>
      <UiSwitch
        v-if="store.isMapFiltered"
        v-model="store.hideOthers"
        :label="t('mapFilters.hideOthersOnMap')"
        class="tw:shrink-0 tw:px-3 tw:pb-1"
      />
      <h3
        v-if="rows.length"
        class="tw:m-0 tw:px-2 tw:py-1 tw:text-sm tw:font-medium"
      >
        {{ t('thresholds.activeThresholdCrossings') }}
      </h3>
      <p v-else-if="store.crossings.length" class="tw:m-0 tw:px-3 tw:py-2">
        {{
          isOnlyUncrossed
            ? t('thresholds.uncrossedOnMap')
            : t('thresholds.noneSelected')
        }}
      </p>
      <output v-else class="tw:block tw:px-3 tw:py-2">
        {{
          store.locationCount === 0
            ? t('thresholds.noCrossingsReported', { node: nodeName })
            : t('thresholds.countNotAvailable')
        }}
      </output>
      <!-- Whether the nodes below have crossings is not known yet -->
      <ThresholdsNotice
        v-if="belowUnknown"
        :text="
          allNodes.status === 'loading'
            ? t('thresholds.belowLoading')
            : t('thresholds.belowNotAvailable')
        "
        :retry="allNodes.status === 'failed'"
        :busy="allNodes.retrying"
        @retry="allNodes.retry()"
      />
      <ThresholdsNotice
        v-else-if="isQuietParent && allNodes.stale"
        :text="notUpdated(allNodes.checkedAt)"
        retry
        :busy="allNodes.retrying"
        @retry="allNodes.retry()"
      />
      <div v-if="showBelow" class="tw:flex-1 tw:min-h-0 tw:overflow-auto">
        <h3 class="tw:m-0 tw:px-3 tw:py-1 tw:text-sm tw:font-medium">
          {{ t('thresholds.crossingsBelow') }}
        </h3>
        <ThresholdNodesTree
          :nodes="belowNodes"
          :label="t('thresholds.crossingsBelow')"
          @open="openNode"
        />
      </div>
      <!-- Important to have item-height as it greatly improves performance -->
      <div
        v-if="rows.length || !showBelow"
        class="tw:relative tw:flex tw:min-h-0 tw:flex-1 tw:flex-col"
      >
        <!-- The marks take 24px, of which the margin of the rows is 8 -->
        <UiVirtualList
          ref="virtualScroll"
          :aria-label="t('thresholds.activeThresholdCrossings')"
          class="scroll-container tw:flex-1"
          :class="{ 'tw:ps-4': hasMarks }"
          :items="rows"
          :item-height="52"
        >
          <template #default="{ item: group }">
            <div class="tw:my-1 tw:mx-2">
              <ThresholdSummary
                :crossings="group"
                :now="now"
                :isSelected="group[0].locationId === locationIds"
                :offMap="isOffMap(group[0].locationId)"
                :selectable="selectable"
                @navigate="onRowNavigate(group[0].locationId, $event)"
              />
            </div>
          </template>
        </UiVirtualList>
        <UiScrollMarks
          v-model:shown="hasMarks"
          :aria-label="t('thresholds.marks')"
          :sections="levelSections"
          :list="virtualScroll"
        />
      </div>
    </template>

    <div :class="footerClasses">
      <template v-if="nodeName">{{ nodeName }} · </template>
      <!-- Not "0 locations" above a list of nodes that have crossings -->
      <template v-if="store.locationCount !== undefined && !showBelow">
        {{
          store.selectedWarningLevelIds.length && !isOnlyUncrossed
            ? t(
                'thresholds.locationsFiltered',
                { shown: shownCount, count: store.locationCount },
                store.locationCount,
              )
            : t('thresholds.locations', store.locationCount)
        }}
        ·
      </template>
      {{ checked(request.checkedAt) }}
    </div>
  </template>
</template>

<script setup lang="ts">
import UiButton from '@/components/ui/button/UiButton.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiChipGroup from '@/components/ui/chip/UiChipGroup.vue'
import UiToggle from '@/components/ui/button/UiToggle.vue'
import UiToggleGroup from '@/components/ui/button/UiToggleGroup.vue'
import { UiSwitch } from '@/components/ui/field'
import {
  UiScrollMarks,
  type UiScrollSection,
} from '@/components/ui/scroll-marks'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
import ThresholdLevelMark from '@/components/thresholds/ThresholdLevelMark.vue'
import ThresholdNodesTree from '@/components/thresholds/ThresholdNodesTree.vue'
import ThresholdSummary from '@/components/thresholds/ThresholdSummary.vue'
import ThresholdsNotice from '@/components/thresholds/ThresholdsNotice.vue'

import type { TopologyNode } from '@deltares/fews-pi-requests'
import { computed, watch, nextTick, onMounted, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import type { NavigateRoute } from '@/lib/router/types'
import { runsOf } from '@/lib/list/runs'
import { nodeHasMap, recursiveUpdateNode } from '@/lib/topology/nodes'
import { getLevelText } from '@/lib/map/filterText'
import { toCheckedTime } from '@/lib/thresholds/checkedTime'
import type { WarningLevel } from '@/lib/thresholds/types'
import { crossingNodeTree, groupByLocation } from '@/lib/thresholds/overview'
import type { ColumnItem } from '@/components/general/ColumnItem'

import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { useSystemTimeStore } from '@/stores/systemTime'

const { t } = useI18n()
const store = useWarningLevelsStore()
const topologyNodesStore = useTopologyNodesStore()
const systemTimeStore = useSystemTimeStore()

interface Props {
  topologyNode?: TopologyNode
  locationIds?: string
}
const props = defineProps<Props>()

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const request = computed(() => store.request)
const allNodes = computed(() => store.allNodes)

const nodeName = computed(() => props.topologyNode?.name ?? '')

const footerClasses =
  'tw:shrink-0 tw:border-t tw:border-(--ui-border) tw:px-3 tw:py-1 tw:text-sm tw:text-muted'

// All nodes where there is no node, or one without levels of its own, unless
// the user chose otherwise
const scope = computed<'node' | 'all'>({
  get() {
    if (store.scopeChoice) return store.scopeChoice
    const node = props.topologyNode
    const noLevels =
      !node?.filterIds?.length ||
      (request.value.status === 'ready' && store.kind === 'noLevels')
    return noLevels ? 'all' : 'node'
  },
  set: (value) => (store.scopeChoice = value),
})

const selectable = computed<boolean>(() => {
  const node = props.topologyNode
  return node !== undefined && nodeHasMap(node)
})

// Per minute, so the rows are not sorted again every second
const now = computed(
  () => Math.floor(systemTimeStore.systemTime.getTime() / 60_000) * 60_000,
)

const rows = computed(() =>
  groupByLocation(store.selectedCrossings, now.value, store.levelOrder),
)

// The rows are in the order of their highest level: a mark for each level
const hasMarks = ref<boolean>()
const levelSections = computed(() =>
  runsOf(rows.value, ([crossing]) => crossing.levelId).map(
    ({ index, rows: groups }): UiScrollSection => {
      const [crossing] = groups[0]
      return {
        id: crossing.levelId,
        index,
        // As in the rows
        label:
          crossing.levelName ??
          t('thresholds.severity', { severity: crossing.severity }),
        detail: t('thresholds.locations', groups.length),
        ownColor: crossing.color,
        strong: true,
      }
    },
  ),
)

// Severity 0 is not a crossing, and not counted
const shownCount = computed(
  () => rows.value.filter((group) => group.some((c) => c.severity > 0)).length,
)

// A level of severity 0 has no rows: FEWS only counts its locations
const isOnlyUncrossed = computed(
  () =>
    store.selectedWarningLevelIds.length > 0 &&
    store.selectedWarningLevels.every((level) => level.severity === 0),
)

function isOffMap(locationId: string): boolean {
  return store.locationsOnMap?.has(locationId) === false
}

const menuItems = computed(() =>
  recursiveUpdateNode(store.menuNodes, undefined, false, undefined),
)
const counts = computed(
  () =>
    new Map(
      store.allNodes.counts.flatMap(({ id, count }) =>
        count ? [[id, count] as const] : [],
      ),
    ),
)

// A node that only holds other nodes has no page of its own
function canOpen(id: string): boolean {
  const node = topologyNodesStore.getNodeById(id)
  return !!node && (!node.topologyNodes?.length || !!node.filterIds?.length)
}

const allTree = computed(() =>
  crossingNodeTree(menuItems.value, counts.value, canOpen),
)

function findItem(items: ColumnItem[], id: string): ColumnItem | undefined {
  for (const item of items) {
    const found = item.id === id ? item : findItem(item.children ?? [], id)
    if (found) return found
  }
  return undefined
}

const belowNodes = computed(() => {
  const id = props.topologyNode?.id
  const item = id === undefined ? undefined : findItem(menuItems.value, id)
  return crossingNodeTree(item?.children ?? [], counts.value, canOpen).nodes
})

// A node with nodes below where no level is crossed at its own locations, also
// when FEWS does send its levels
const isQuietParent = computed(
  () =>
    store.locationCount === 0 && !!props.topologyNode?.topologyNodes?.length,
)

const showBelow = computed(
  () => isQuietParent.value && belowNodes.value.length > 0,
)

const belowUnknown = computed(
  () => isQuietParent.value && allNodes.value.status !== 'ready',
)

// What FEWS counts for a node of which no node below with a count is listed
const unlistedCount = computed(() => store.thresholds?.locationCount ?? 0)

/** A row that is pressed again closes its chart, and moves nothing */
function onRowNavigate(locationId: string, to: NavigateRoute) {
  const isClosed = locationId === props.locationIds
  store.showOnMap(isClosed ? undefined : locationId)
  emit('navigate', to)
}

const selectedLevelText = computed(() =>
  getLevelText(
    store.selectedWarningLevels.map(levelName),
    (key, named, plural) =>
      plural === undefined ? t(key, named) : t(key, named, plural),
  ),
)

const scopeToggles = useTemplateRef('scopeToggles')

/** The line goes with its button, so the focus goes to what is above it */
async function clearLevels() {
  store.clearLevels()
  await nextTick()
  const toggles = scopeToggles.value?.$el as HTMLElement | undefined
  toggles?.querySelector<HTMLElement>('[aria-pressed="true"]')?.focus()
}

function openNode(nodeId: string) {
  emit('navigate', { name: 'TopologyDisplay', params: { nodeId } })
}

function notUpdated(date: Date | undefined) {
  return t('thresholds.notUpdated', { time: toCheckedTime(date) })
}

function checked(date: Date | undefined) {
  return t('thresholds.checked', { time: toCheckedTime(date) })
}

const virtualScroll = useTemplateRef('virtualScroll')

// Scroll to the selected item
async function scrollToSelectedItem() {
  if (!virtualScroll.value) return
  const selectedIndex = rows.value.findIndex(
    (group) => group[0].locationId === props.locationIds,
  )
  if (selectedIndex !== -1) {
    // Wait for the next DOM update cycle
    await nextTick()
    // Scroll to the item
    virtualScroll.value?.scrollToIndex(selectedIndex)
  }
}

// Not on each new minute: that would scroll away from what is being read
watch(
  [() => props.locationIds, () => store.selectedCrossings],
  scrollToSelectedItem,
  { flush: 'post' },
)

// Scroll to the selected item when we directly navigate to the page
onMounted(scrollToSelectedItem)

function levelName(level: WarningLevel) {
  return level.name || t('thresholds.severity', { severity: level.severity })
}

// The count in full, so it is not taken for a part of the name
function levelLabel(level: WarningLevel) {
  const name = levelName(level)
  const count = level.locationCount
  return count === undefined
    ? t('thresholds.levelNotCounted', { name })
    : t('thresholds.levelLabel', { name, count }, count)
}

// With the name in full: a long one is cut off on the button
function levelTitle(level: WarningLevel) {
  const name = levelName(level)
  return level.severity > 0 ? `${name}. ${t('thresholds.levelHint')}` : name
}

function showSeverityZeroSeparator(index: number): boolean {
  if (index <= 0) return false
  const levels = store.warningLevels
  const currentSeverity = levels[index]?.severity
  const previousSeverity = levels[index - 1]?.severity
  return currentSeverity === 0 && previousSeverity !== 0
}
</script>

<style scoped>
.level-count::after {
  content: ' ' attr(data-unit);
}

.severity-zero-separator {
  border-left: 1px solid var(--ui-border);
}
</style>
