<template>
  <div
    v-if="warningLevelsStore.warningLevels.length"
    class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2 tw:justify-between"
  >
    {{ t('thresholds.warningSeverityLevels') }}
    <UiMenu v-if="hasMultipleCrossingsAtLocation">
      <UiMenuTrigger variant="tonal"
        >{{ t('thresholds.count') }}: {{ t(`thresholds.countBy.${countType}`)
        }}<UiIcon name="mdi-chevron-down" />
      </UiMenuTrigger>
      <UiMenuContent>
        <UiMenuRadioGroup v-model:value="countType">
          <UiMenuRadioItem v-for="type in countTypes" :key="type" :value="type">
            {{ t(`thresholds.countBy.${type}`) }}
          </UiMenuRadioItem>
        </UiMenuRadioGroup>
      </UiMenuContent>
    </UiMenu>
  </div>
  <UiChipGroup
    v-if="warningLevelsStore.warningLevels.length"
    :aria-label="t('thresholds.warningSeverityLevels')"
    class="tw:px-2 tw:py-2 tw:flex tw:flex-wrap tw:flex-none"
    v-model="warningLevelsStore.selectedWarningLevelIds"
    multiple
    column
  >
    <template
      v-for="(level, index) in warningLevelsStore.warningLevels"
      :key="level.id"
    >
      <div
        v-if="showSeverityZeroSeparator(index)"
        class="tw:my-1 severity-zero-separator tw:h-6"
        aria-hidden="true"
      ></div>
      <UiChip :value="level.id" square>
        <img
          v-if="level.icon"
          width="20"
          height="20"
          :src="level.icon"
          alt=""
        />{{ level.name }}
        <span class="tw:ms-2">{{
          countType === 'Locations' ? level.locationCount : level.count
        }}</span>
      </UiChip>
    </template>
  </UiChipGroup>
  <h3
    v-if="warningLevelsStore.warningLevels.length"
    class="tw:m-0 tw:p-2 tw:text-sm tw:font-medium"
  >
    {{ t('thresholds.activeThresholdCrossings') }}
  </h3>
  <div v-else class="tw:p-4 tw:text-muted">
    {{ t('thresholds.noThresholdCrossing') }}
  </div>
  <!-- Important to have item-height as it greatly improves performance -->
  <UiVirtualList
    ref="virtualScroll"
    :aria-label="t('thresholds.activeThresholdCrossings')"
    class="scroll-container tw:flex-1"
    :items="groupedCrossings"
    :item-height="52"
  >
    <template #default="{ item: crossingsGroup }">
      <div class="tw:my-1 tw:mx-2">
        <ThresholdSummary
          :crossings="crossingsGroup"
          :isSelected="crossingsGroup[0].locationId === locationIds"
          :selectable="selectable"
          @navigate="emit('navigate', $event)"
        />
      </div>
    </template>
  </UiVirtualList>
</template>

<script setup lang="ts">
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiChipGroup from '@/components/ui/chip/UiChipGroup.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import {
  UiMenu,
  UiMenuTrigger,
  UiMenuContent,
  UiMenuRadioGroup,
  UiMenuRadioItem,
} from '@/components/ui/menu'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'

import type {
  LevelThresholdCrossings,
  TopologyNode,
} from '@deltares/fews-pi-requests'
import { computed, watch, nextTick, onMounted, useTemplateRef, ref } from 'vue'
import { useI18n } from 'vue-i18n'

import type { NavigateRoute } from '@/lib/router/types'
import { nodeHasMap } from '@/lib/topology/nodes'

import { useWarningLevelsStore } from '@/stores/warningLevels'

import ThresholdSummary from '@/components/thresholds/ThresholdSummary.vue'

const { t } = useI18n()
const warningLevelsStore = useWarningLevelsStore()

interface Props {
  topologyNode?: TopologyNode
  locationIds?: string
}
const props = defineProps<Props>()

interface Emits {
  navigate: [to: NavigateRoute]
}
const emit = defineEmits<Emits>()

const selectable = computed<boolean>(() => {
  const node = props.topologyNode
  return node !== undefined && nodeHasMap(node)
})

const virtualScroll = useTemplateRef('virtualScroll')

const countTypes = ['Locations', 'Crossings'] as const
const countType = ref<(typeof countTypes)[number]>('Locations')

const groupedCrossings = computed(() => {
  const grouped: Record<string, LevelThresholdCrossings[]> = {}
  warningLevelsStore.selectedCrossings.forEach((crossing) => {
    const key = crossing.locationId
    if (!grouped[key]) {
      grouped[key] = []
    }
    grouped[key].push(crossing)
  })
  return Object.values(grouped)
})

// Only show the menu if there are multiple crossings at a location
// otherwise switching between locations or crossings changes nothing
const hasMultipleCrossingsAtLocation = computed(() =>
  groupedCrossings.value.some((group) => group.length > 1),
)

// Scroll to the selected item
async function scrollToSelectedItem() {
  if (!virtualScroll.value) return
  const selectedIndex = groupedCrossings.value.findIndex(
    (group) => group[0].locationId === props.locationIds,
  )
  if (selectedIndex !== -1) {
    // Wait for the next DOM update cycle
    await nextTick()
    // Scroll to the item
    virtualScroll.value.scrollToIndex(selectedIndex)
  }
}

watch([() => props.locationIds, groupedCrossings], scrollToSelectedItem)

// Scroll to the selected item when we directly navigate to the page
onMounted(scrollToSelectedItem)

function showSeverityZeroSeparator(index: number): boolean {
  if (index <= 0) return false
  const levels = warningLevelsStore.warningLevels
  const currentSeverity = levels[index]?.severity
  const previousSeverity = levels[index - 1]?.severity
  return currentSeverity === 0 && previousSeverity !== 0
}
</script>

<style scoped>
.severity-zero-separator {
  border-left: 1px solid var(--ui-border);
}
</style>
