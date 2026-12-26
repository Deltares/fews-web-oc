<template>
  <UiList :aria-label="t('thresholds.keyTitle')">
    <UiListSubheader>{{ t('thresholds.keyTitle') }}</UiListSubheader>
    <li v-if="hasNoNames" class="threshold-levels__note">
      {{ t('thresholds.namesNotAvailable') }}
    </li>
    <li v-for="level in levels" :key="level.id">
      <component
        :is="isButton(level) ? 'button' : 'div'"
        class="threshold-levels__level"
        :class="{ 'threshold-levels__level--quiet': isQuiet(level) }"
        v-bind="isButton(level) ? buttonProps(level) : undefined"
        @click="isButton(level) && toggle(level.id)"
      >
        <span class="threshold-levels__line">
          <ThresholdLevelMark
            v-if="!hasIconPerKind(level)"
            :icon="level.marks[0].icon"
          />
          <span class="threshold-levels__name">{{ nameOf(level) }}</span>
          <UiIcon v-if="isSelected(level)" name="mdi-check" size="sm" />
          <span class="threshold-levels__count">{{ countOf(level) }}</span>
        </span>
        <!-- Which icon is of which kind of location -->
        <template v-if="hasIconPerKind(level)">
          <span
            v-for="mark in level.marks"
            :key="mark.icon ?? ''"
            class="threshold-levels__detail"
          >
            <ThresholdLevelMark :icon="mark.icon" />
            <span
              >{{ kindsOf(mark)
              }}<template v-if="!mark.icon"
                >: {{ t('thresholds.ownIcon') }}</template
              ></span
            >
          </span>
        </template>
        <span
          v-else-if="level.isCrossed && !level.marks[0].icon"
          class="threshold-levels__detail"
        >
          {{ t('thresholds.ownIcon') }}
        </span>
        <span v-if="hasHidden(level)" class="threshold-levels__detail">
          <UiIcon name="mdi-eye-off-outline" size="sm" />
          {{ t('thresholds.someHidden') }}
        </span>
      </component>
    </li>
  </UiList>
</template>

<script setup lang="ts">
/**
 * All threshold levels of the node of the map with their icons and names in
 * full, also the levels that no location crosses now.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import ThresholdLevelMark from '@/components/thresholds/ThresholdLevelMark.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiList, UiListSubheader } from '@/components/ui/list'
import type { LocationKind } from '@/lib/map'
import type {
  LevelMark,
  ThresholdKeyLevel,
} from '@/lib/thresholds/thresholdKey'
import { useLevelTexts } from '@/services/useLevelTexts'

const props = defineProps<{
  levels: ThresholdKeyLevel[]
  canSelect: boolean
  kinds: { kind: LocationKind; name: string }[]
  hiddenKinds: string[]
}>()
const selected = defineModel<string[]>('selected', { required: true })

const { t } = useI18n()
const { nameOf, labelOf, unitOf } = useLevelTexts()

const hasNoNames = computed(() => props.levels.some(({ name }) => !name))

const isButton = (level: ThresholdKeyLevel) => props.canSelect && level.isListed
const isSelected = (level: ThresholdKeyLevel) =>
  isButton(level) && selected.value.includes(level.id)
const hasIconPerKind = (level: ThresholdKeyLevel) => level.marks.length > 1

function hasHidden(level: ThresholdKeyLevel): boolean {
  return level.marks.some(({ kindIds }) =>
    kindIds.some((id) => props.hiddenKinds.includes(id)),
  )
}

function kindsOf({ kindIds }: LevelMark): string {
  return props.kinds
    .filter(({ kind }) => kindIds.includes(kind.id))
    .map(({ name }) => name)
    .join(', ')
}

/** Not crossed, as far as FEWS says */
const isQuiet = ({ count, isCrossed, severity }: ThresholdKeyLevel) =>
  !isCrossed && (count !== undefined || severity <= 0)

function countOf({ count, severity }: ThresholdKeyLevel): string {
  if (severity <= 0 && count === undefined) return ''
  // It may well be crossed: FEWS did not say by which locations
  if (count === undefined) return t('thresholds.countNotAvailable')
  return count > 0 || severity <= 0
    ? `${count} ${unitOf(count)}`
    : t('thresholds.notCrossed')
}

function buttonProps(level: ThresholdKeyLevel) {
  return {
    type: 'button',
    'aria-pressed': isSelected(level),
    title: `${labelOf(level)}. ${t('thresholds.levelHint')}`,
  }
}

function toggle(id: string): void {
  selected.value = selected.value.includes(id)
    ? selected.value.filter((other) => other !== id)
    : [...selected.value, id]
}
</script>

<style scoped>
/* A list row (src/components/ui/list/classes.ts) that toggles the level */
.threshold-levels__level {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: var(--ui-item-height);
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  box-sizing: border-box;
  padding: 4px var(--ui-control-px);
  border: 0;
  border-radius: max(0px, calc(var(--ui-radius-container) - 2px));
  background: transparent;
  color: var(--ui-on-surface);
  font: inherit;
  text-align: start;
}

button.threshold-levels__level {
  cursor: pointer;
}

@media (hover: hover) {
  button.threshold-levels__level:hover {
    background-color: var(--ui-hover);
  }
}

.threshold-levels__level:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: calc(-1 * var(--ui-ring-width));
}

.threshold-levels__level[aria-pressed='true'] {
  background-color: var(--ui-on-surface);
  color: var(--ui-surface);
}

.threshold-levels__level--quiet:not([aria-pressed='true']) {
  color: var(--ui-muted);
}

.threshold-levels__line,
.threshold-levels__detail {
  display: flex;
  min-width: 0;
  align-items: center;
  gap: 8px;
}

.threshold-levels__detail {
  padding-inline-start: 24px;
  font-size: calc(var(--ui-font-size) - 0.125rem);
}

.threshold-levels__name {
  min-width: 0;
  overflow-wrap: anywhere;
}

.threshold-levels__count {
  flex: none;
  margin-inline-start: auto;
}

.threshold-levels__note {
  padding-inline: var(--ui-control-px);
  color: var(--ui-muted);
}
</style>
