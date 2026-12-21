<template>
  <UiButton
    :class="rail ? 'rail-thresholds' : 'app-bar-thresholds'"
    :title="rail ? t('sidePanel.thresholds') : undefined"
    variant="text"
    size="sm"
    :aria-pressed="active"
    :active="active"
    :aria-label="rail ? t('sidePanel.thresholds') : 'Thresholds button'"
    :aria-description="
      warningCount ? t('thresholds.warningCount', warningCount) : undefined
    "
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
    <span v-if="rail" aria-hidden="true">{{ warningCount }}</span>
    <span
      v-else-if="warningCount"
      class="app-bar-warning-count"
      aria-hidden="true"
      >{{ t('thresholds.warningCount', warningCount) }}</span
    >
  </UiButton>
</template>

<script lang="ts" setup>
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { useWarningLevelsStore } from '@/stores/warningLevels'

const warningLevelsStore = useWarningLevelsStore()
const { t } = useI18n()
const warningCount = computed(() =>
  warningLevelsStore.warningLevels.reduce(
    (total, level) => total + (level.severity > 0 ? level.count : 0),
    0,
  ),
)

interface Props {
  active: boolean
  rail?: boolean
}
defineProps<Props>()

const maxWarningLevelColor = computed(() => {
  const maxWarningLevel = warningLevelsStore.warningLevels.find(
    (warningLevel) => warningLevel.count > 0,
  )
  const foundCrossing = warningLevelsStore.crossings.find(
    (crossing) => crossing.warningLevelId === maxWarningLevel?.id,
  )
  return foundCrossing?.color
})
</script>
