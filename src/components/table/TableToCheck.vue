<template>
  <fieldset class="table-to-check" data-testid="table-to-check">
    <legend class="tw:sr-only">{{ t('timeSeriesTable.toCheck.label') }}</legend>
    <UiChip class="table-to-check__chip" variant="tonal">
      <UiTooltip :text="previousHint" side="top">
        <template #activator="{ props: tooltipProps }">
          <button
            v-bind="tooltipProps"
            type="button"
            class="table-to-check__action"
            data-testid="to-check-previous"
            :aria-label="t('timeSeriesTable.toCheck.previous')"
            :aria-keyshortcuts="previousKeys.ariaKeyshortcuts.value"
            :aria-disabled="count === 0 ? 'true' : undefined"
            @click="emit('step', -1)"
          >
            <UiIcon name="mdi-chevron-left" size="15px" />
          </button>
        </template>
      </UiTooltip>
      <UiMenu>
        <MenuTrigger
          class="table-to-check__action table-to-check__count"
          data-testid="to-check-count"
          :aria-label="countLabel"
        >
          <span class="table-to-check__wide">{{ wideText }}</span>
          <span class="table-to-check__narrow">{{ narrowText }}</span>
        </MenuTrigger>
        <UiMenuContent>
          <UiMenuCheckboxItem
            v-for="kind in problemKinds"
            :key="kind"
            :value="kind"
            :checked="kinds.includes(kind)"
            :data-testid="`to-check-kind-${kind}`"
            @update:checked="(checked: boolean) => setKind(kind, checked)"
          >
            <span class="table-to-check__kind">{{
              t(kindMenuTexts[kind])
            }}</span>
            <span class="table-to-check__kind-count">{{ counts[kind] }}</span>
          </UiMenuCheckboxItem>
          <p v-if="moreRows" class="table-to-check__note">
            {{ t('timeSeriesTable.toCheck.loadedOnly') }}
          </p>
        </UiMenuContent>
      </UiMenu>
      <UiTooltip :text="nextHint" side="top">
        <template #activator="{ props: tooltipProps }">
          <button
            v-bind="tooltipProps"
            type="button"
            class="table-to-check__action"
            data-testid="to-check-next"
            :aria-label="t('timeSeriesTable.toCheck.next')"
            :aria-keyshortcuts="nextKeys.ariaKeyshortcuts.value"
            :aria-disabled="count === 0 ? 'true' : undefined"
            @click="emit('step', 1)"
          >
            <UiIcon name="mdi-chevron-right" size="15px" />
          </button>
        </template>
      </UiTooltip>
    </UiChip>
    <output
      class="table-to-check__stop"
      data-testid="to-check-stop"
      aria-live="polite"
      aria-atomic="true"
      >{{ stopText }}</output
    >
  </fieldset>
</template>

<script setup lang="ts">
/**
 * "‹ 4 to check ›" in the status line of the table: the steps to the
 * previous and next problem, and between them the number, which opens the
 * menu of the kinds to step through. After a step it says where it is,
 * "2 of 4", and names the problem for a screen reader and next to it.
 */
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { MenuTrigger } from '@ui-sdk/vue/menu'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiTooltip from '@/components/ui/tooltip/UiTooltip.vue'
import { UiMenu, UiMenuCheckboxItem, UiMenuContent } from '@/components/ui/menu'
import { problemKinds, type ProblemKind } from '@/lib/table/problems'
import { useDefinedShortcutHint } from '@/services/useShortcut'
import { kindMenuTexts } from './problemTexts'

const props = defineProps<{
  /** The number of problems of the chosen kinds */
  count: number
  /** The stop the table is at, from 1; 0 before the first step */
  position: number
  /** The number of problems of each kind */
  counts: Record<ProblemKind, number>
  /** What the stop is, such as "Gap, Level North, 14:00 to 16:00" */
  stopText: string
  /** More rows can be loaded: the numbers are those of the loaded rows */
  moreRows: boolean
}>()

const kinds = defineModel<ProblemKind[]>('kinds', { required: true })

const emit = defineEmits<{ step: [direction: 1 | -1] }>()

const { t } = useI18n()
const nextKeys = useDefinedShortcutHint('table.nextToCheck')
const previousKeys = useDefinedShortcutHint('table.previousToCheck')

const nextHint = computed(
  () => `${t('timeSeriesTable.toCheck.next')} (${nextKeys.text.value})`,
)
const previousHint = computed(
  () => `${t('timeSeriesTable.toCheck.previous')} (${previousKeys.text.value})`,
)

const wideText = computed(() =>
  props.position > 0
    ? t('timeSeriesTable.toCheck.position', {
        position: props.position,
        count: props.count,
      })
    : t('timeSeriesTable.toCheck.count', { count: props.count }),
)
const narrowText = computed(() =>
  props.position > 0 ? `${props.position}/${props.count}` : `${props.count}`,
)
const countLabel = computed(() => {
  const text = t('timeSeriesTable.toCheck.count', { count: props.count })
  const where = props.moreRows
    ? `${text}, ${t('timeSeriesTable.toCheck.loadedOnly')}`
    : text
  return `${where}. ${t('timeSeriesTable.toCheck.choose')}`
})

function setKind(kind: ProblemKind, checked: boolean) {
  kinds.value = problemKinds.filter((item) =>
    item === kind ? checked : kinds.value.includes(item),
  )
}
</script>

<style scoped>
.table-to-check {
  /* A fieldset: without the frame and the room a browser gives it */
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}

.table-to-check__chip {
  flex: none;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 24px;
  min-height: 24px;
  padding-inline: 2px;
  font: inherit;
}

.table-to-check__action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  min-height: 24px;
  padding: 0;
  border: 0;
  border-radius: var(--ui-radius-control);
  color: inherit;
  background: transparent;
  font: inherit;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  cursor: pointer;
}

.table-to-check__action:hover {
  background: var(--ui-hover);
}

.table-to-check__action[aria-disabled='true'] {
  opacity: 0.5;
  cursor: not-allowed;
}

.table-to-check__action:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}

.table-to-check__count {
  padding-inline: 4px;
}

.table-to-check__narrow {
  display: none;
}

.table-to-check__kind {
  flex: 1;
}

.table-to-check__kind-count {
  margin-inline-start: 16px;
  color: var(--ui-muted);
  font-variant-numeric: tabular-nums;
}

.table-to-check__note {
  margin: 4px 0 0;
  padding: 6px var(--ui-control-px) 4px;
  border-top: var(--ui-border-width) solid var(--ui-border);
  color: var(--ui-muted);
}

.table-to-check__stop {
  flex: 0 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--ui-muted);
}

/* The status line is the container: the name of the stop goes first */
@container (max-width: 640px) {
  .table-to-check__stop {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .table-to-check__wide {
    display: none;
  }

  .table-to-check__narrow {
    display: inline;
  }
}
</style>
