<template>
  <UiButton
    v-if="rail"
    class="rail-thresholds"
    :title="t('sidePanel.thresholds')"
    size="sm"
    :aria-pressed="active"
    :active="active"
    :aria-label="t('sidePanel.thresholds')"
    :aria-description="description"
  >
    <svg
      v-if="maxWarningLevelColor"
      width="24"
      height="24"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      aria-hidden="true"
    >
      <path
        stroke="black"
        stroke-width="1"
        :fill="maxWarningLevelColor"
        d="M8.2679491924311 3.7727586640478a2 2 0 0 1 3.4641016151378 0l6.0358983848622 10.454482671904a2 2 0 0 1 -1.7320508075689 3l-12.071796769724 0a2 2 0 0 1 -1.7320508075689 -3z"
      />
      <text
        x="10"
        y="14"
        text-anchor="middle"
        fill="black"
        font-size="10"
        font-weight="bold"
        font-family="arial"
      >
        !
      </text>
    </svg>
    <UiIcon v-else name="mdi-alert" size="1.5em" />
    <!-- Drawn by CSS, like UiCountBadge: it is not part of the name -->
    <span
      aria-hidden="true"
      :data-mark="mark"
      class="tw:before:content-[attr(data-mark)]"
    />
  </UiButton>
  <UiIconButton
    v-else
    icon="mdi-alert-outline"
    :label="t('sidePanel.thresholds')"
    :aria-pressed="active"
    :active="active"
    :aria-description="description"
  >
    <UiCountBadge v-if="count" :count="count" :style="countStyle" />
    <!-- What is not a number of crossings: loading, failed or no number -->
    <span
      v-else-if="mark !== '0'"
      aria-hidden="true"
      :data-mark="mark"
      class="tw:before:content-[attr(data-mark)] tw:absolute tw:top-px tw:end-0 tw:min-w-[1.125rem] tw:rounded-full tw:px-1 tw:text-center tw:text-[0.75rem] tw:leading-[1.125rem] tw:bg-(--ui-surface) tw:text-(--ui-on-surface) tw:outline-solid tw:outline-1 tw:-outline-offset-1"
    />
  </UiIconButton>
</template>

<script lang="ts" setup>
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiCountBadge from '@/components/ui/badge/UiCountBadge.vue'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { isHexColor, onColor } from '@/services/useBranding/palette'
import { useWarningLevelsStore } from '@/stores/warningLevels'
import { useTopologyNodesStore } from '@/stores/topologyNodes'
import { toCheckedTime } from '@/lib/thresholds/checkedTime'

interface Props {
  active: boolean
  rail?: boolean
}
defineProps<Props>()

const store = useWarningLevelsStore()
const topologyNodesStore = useTopologyNodesStore()
const { t } = useI18n()

// "…" loading, "?" failed, "–" no number, "4 ?" out of date
const mark = computed(() => {
  const { status, stale } = store.request
  if (status === 'idle') return '–'
  if (status === 'loading') return '…'
  if (status === 'failed') return '?'
  const count = store.locationCount ?? '–'
  return stale ? `${count} ?` : `${count}`
})

/** The count, when the badge can show it as a number */
const count = computed(() =>
  store.request.stale ? undefined : store.locationCount || undefined,
)

const description = computed(() => {
  const { status, stale, checkedAt } = store.request
  if (status === 'idle') return t('thresholds.noNode')
  if (status === 'loading') return t('thresholds.loading')
  if (status === 'failed') return t('thresholds.notAvailable')
  const locations = store.locationCount
  let text: string
  if (locations) {
    text = t('thresholds.locationsWithCrossings', locations)
  } else if (locations === 0) {
    const node = topologyNodesStore.getNodeById(store.nodeId ?? '')?.name
    text = t('thresholds.noCrossingsReported', { node: node ?? store.nodeId })
  } else if (store.kind === 'unknown') {
    text = t('thresholds.notAvailable')
  } else if (store.kind === 'noLevels') {
    text = t('thresholds.noOwnLevels')
  } else {
    text = t('thresholds.countNotAvailable')
  }
  if (!stale) return text
  return `${text}. ${t('thresholds.notUpdated', { time: toCheckedTime(checkedAt) })}`
})

const maxWarningLevelColor = computed(() =>
  store.request.status === 'ready' ? store.highestCrossing?.color : undefined,
)

// The number in the colour of the most severe level that is crossed
const countStyle = computed(() => {
  const color = maxWarningLevelColor.value
  if (!isHexColor(color)) return undefined
  return { backgroundColor: color, color: onColor(color) }
})
</script>
