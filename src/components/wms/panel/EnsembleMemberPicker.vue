<template>
  <MapControlPanel
    v-model:open="open"
    :label="t('ensembles.member')"
    width="auto"
  >
    <template #activator="{ props: activatorProps }">
      <UiTooltip type="description" :disabled="open">
        <template #activator="{ props: tooltipProps }">
          <UiButton
            v-bind="mergeProps(tooltipProps, activatorProps)"
            prepend-icon="mdi-source-fork mdi-rotate-90"
            class="tw:pe-1 tw:normal-case"
            ref="trigger"
            :aria-label="memberText"
            @keydown="onTriggerKeydown"
            @wheel="onTriggerWheel"
          >
            <span
              class="tw:text-start tw:tabular-nums"
              :style="{ minWidth: `${memberTextLength}ch` }"
            >
              {{ memberText }}
            </span>
            <SelectIcon :active="open" />
          </UiButton>
        </template>
        <strong>{{ ensembleLabel }}</strong>
        <div>{{ memberRangeLabel }}</div>
        <KeyboardHint
          :keys="['←', '→']"
          :label="t('ensembles.previousNextMember')"
          class="tw:pt-2"
        />
      </UiTooltip>
    </template>

    <div class="tw:flex tw:flex-col tw:px-1.5 tw:pt-1 tw:pb-2">
      <span :class="listTitleClasses">{{ ensembleLabel }}</span>
      <span :class="listSubtitleClasses">{{ memberRangeLabel }}</span>
    </div>
    <!-- Not a fieldset: its computed style does not give the grid tracks -->
    <div
      ref="grid"
      role="group"
      :aria-label="t('ensembles.member')"
      class="member-grid"
      :style="{
        '--member-characters': longestMemberId,
        '--member-columns': Math.min(memberIds.length, MAX_COLUMNS),
      }"
      @keydown="onGridKeydown"
      @wheel="onWheel"
    >
      <UiButton
        v-for="(memberId, index) in memberIds"
        :key="memberId"
        size="sm"
        class="member-grid__member tw:normal-case tw:tabular-nums"
        :variant="index === selectedIndex ? 'filled' : 'text'"
        :aria-pressed="index === selectedIndex"
        :tabindex="index === Math.max(selectedIndex, 0) ? 0 : -1"
        @click="selectMember(memberId)"
      >
        {{ memberId }}
      </UiButton>
    </div>
  </MapControlPanel>
</template>

<script setup lang="ts">
/**
 * The ensemble member of the layer in the map toolbar. All members are in a
 * grid that opens over the map and stays open, to compare members on the map.
 * The arrow keys and the mouse wheel step through the members.
 */
import type { Ensemble } from '@deltares/fews-wms-requests'
import { computed, mergeProps, nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'

import KeyboardHint from '@/components/general/KeyboardHint.vue'
import SelectIcon from '@/components/general/SelectIcon.vue'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import {
  listSubtitleClasses,
  listTitleClasses,
} from '@/components/ui/list/classes'
import { UiTooltip } from '@/components/ui/tooltip'
import type { EnsembleSelection } from '@/lib/ensemble'
import { toLabel } from '@/lib/utils/toLabel'

const MAX_COLUMNS = 10

interface Props {
  ensembles: Ensemble[]
  /** In a row that slides, which a sideways wheel then moves */
  sliding?: boolean
}
const props = defineProps<Props>()

const { t } = useI18n()

const selection = defineModel<EnsembleSelection | null>({ required: true })

const open = ref(false)
const trigger = useTemplateRef<{ $el: HTMLElement }>('trigger')
const grid = useTemplateRef<HTMLElement>('grid')

defineExpose({
  /** Opens the grid, which moves focus to the selected member */
  focus: () => {
    // Focus returns to the trigger when the grid closes
    trigger.value?.$el.focus()
    open.value = true
  },
})

const memberIds = computed<string[]>(
  () =>
    props.ensembles.find(
      (ensemble) => ensemble.ensembleId === selection.value?.ensembleId,
    )?.ensembleMemberIds ?? [],
)
const longestMemberId = computed(() =>
  Math.max(1, ...memberIds.value.map((memberId) => memberId.length)),
)
const selectedMemberId = computed(() => selection.value?.ensembleMemberId)
const selectedIndex = computed(() =>
  memberIds.value.indexOf(selectedMemberId.value ?? ''),
)

// "1 of 50" only when the members are numbered so; a member keeps its own name
const isNumbered = computed(() =>
  memberIds.value.every((memberId, index) => memberId === String(index + 1)),
)
function toMemberText(id: string): string {
  return isNumbered.value
    ? t('ensembles.memberOf', { member: id, count: memberIds.value.length })
    : t('ensembles.memberName', { member: id })
}
const memberText = computed(() => toMemberText(selectedMemberId.value ?? ''))
// As wide as for the longest member, so that the button does not move
const memberTextLength = computed(
  () => toMemberText('0'.repeat(longestMemberId.value)).length,
)

const ensembleLabel = computed(() => toLabel(selection.value?.ensembleId ?? ''))
const memberRangeLabel = computed(() =>
  t('ensembles.membersRange', {
    range: `${memberIds.value[0] ?? ''}–${memberIds.value.at(-1) ?? ''}`,
  }),
)

function selectMember(ensembleMemberId: string): void {
  if (!selection.value || ensembleMemberId === selectedMemberId.value) return
  selection.value = {
    ensembleId: selection.value.ensembleId,
    ensembleMemberId,
  }
}

function selectRelative(step: number): void {
  const memberId = memberIds.value[selectedIndex.value + step]
  if (selectedIndex.value !== -1 && memberId !== undefined) {
    selectMember(memberId)
  }
}

function onTriggerKeydown(event: KeyboardEvent): void {
  const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
  if (step === undefined) return
  event.preventDefault()
  selectRelative(step)
}

// The number of columns depends on the space, e.g. on a phone.
function getColumnCount(): number {
  if (!grid.value) return 1
  return getComputedStyle(grid.value).gridTemplateColumns.split(' ').length
}

async function onGridKeydown(event: KeyboardEvent): Promise<void> {
  const step = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -getColumnCount(),
    ArrowDown: getColumnCount(),
  }[event.key]
  if (step === undefined) return

  // Also prevent scrolling when there is no member in this direction.
  event.preventDefault()
  selectRelative(step)
  await nextTick()
  getSelectedButton()?.focus()
}

function getSelectedButton(): HTMLButtonElement | null | undefined {
  return grid.value?.querySelector<HTMLButtonElement>(
    'button[aria-pressed="true"]',
  )
}

// Scroll distance in pixels for a single step. A mouse wheel notch is at least
// this distance and steps once, the small amounts of a trackpad accumulate.
const WHEEL_STEP_DISTANCE = 40
let wheelDistance = 0

function getWheelDelta(event: WheelEvent): number {
  const delta =
    Math.abs(event.deltaX) > Math.abs(event.deltaY)
      ? event.deltaX
      : event.deltaY
  return event.deltaMode === WheelEvent.DOM_DELTA_PIXEL
    ? delta
    : delta * WHEEL_STEP_DISTANCE
}

function onTriggerWheel(event: WheelEvent): void {
  const isSideways = Math.abs(event.deltaX) > Math.abs(event.deltaY)
  if (props.sliding && isSideways) return
  void onWheel(event)
}

async function onWheel(event: WheelEvent): Promise<void> {
  event.preventDefault()
  const delta = getWheelDelta(event)

  // Reset when changing direction, so the selection responds immediately.
  if (Math.sign(delta) !== Math.sign(wheelDistance)) wheelDistance = 0
  wheelDistance += delta
  if (Math.abs(wheelDistance) < WHEEL_STEP_DISTANCE) return
  wheelDistance = 0

  selectRelative(Math.sign(delta))
  await nextTick()
  const button = getSelectedButton()
  if (grid.value?.contains(document.activeElement)) button?.focus()
  else button?.scrollIntoView({ block: 'nearest' })
}
</script>

<style scoped>
.member-grid {
  --member-size: max(
    var(--ui-target-size),
    calc(var(--member-characters) * 1ch + 12px)
  );
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(var(--member-size), 1fr));
  grid-auto-rows: max(var(--ui-control-height-sm), var(--ui-target-size));
  width: calc(var(--member-columns) * var(--member-size));
  max-width: 100%;
  min-width: 0;
  font-size: var(--ui-font-size);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.member-grid__member {
  width: 100%;
  min-width: 0;
  height: 100%;
  padding-inline: 0;
}
</style>
