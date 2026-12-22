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
    <span aria-hidden="true">{{ warningCount }}</span>
  </UiButton>
  <UiIconButton
    v-else
    icon="mdi-alert-outline"
    label="Thresholds button"
    :aria-pressed="active"
    :active="active"
    :aria-description="description"
  >
    <span
      v-if="warningCount"
      class="app-bar-count"
      :style="countStyle"
      aria-hidden="true"
      >{{ warningCount > 99 ? '99+' : warningCount }}</span
    >
  </UiIconButton>
</template>

<script lang="ts" setup>
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { isHexColor, onColor } from '@/services/useBranding/palette'
import { useWarningLevelsStore } from '@/stores/warningLevels'

const warningLevelsStore = useWarningLevelsStore()
const { t } = useI18n()
const warningCount = computed(() =>
  warningLevelsStore.warningLevels.reduce(
    (total, level) => total + (level.severity > 0 ? level.count : 0),
    0,
  ),
)
const description = computed(() =>
  warningCount.value
    ? t('thresholds.warningCount', warningCount.value)
    : undefined,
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

// The number in the colour of the most severe level that is crossed
const countStyle = computed(() => {
  const color = maxWarningLevelColor.value
  if (!isHexColor(color)) return undefined
  return { backgroundColor: color, color: onColor(color) }
})
</script>

<style scoped>
.app-bar-count {
  position: absolute;
  inset-block-start: 1px;
  inset-inline-end: 0;
  min-width: 1.125rem;
  padding-inline: 0.25rem;
  border-radius: 9999px;
  /* Set apart from the icon and the bar, whatever their colours are */
  outline: 1px solid currentColor;
  background-color: var(--ui-error);
  color: var(--ui-on-error);
  font-size: 0.75rem;
  font-weight: 600;
  line-height: 1.125rem;
  font-variant-numeric: tabular-nums;
}
</style>
