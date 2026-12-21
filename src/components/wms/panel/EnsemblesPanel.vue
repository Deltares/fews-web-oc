<template>
  <InformationPanelRow icon="mdi-source-fork mdi-rotate-90">
    <div class="tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1">
      <UiSelect
        v-if="selectableEnsembles.length > 1"
        v-model="ensembleIdValue"
        :items="ensembleItems"
        :aria-label="t('ensembles.ensemble')"
        class="ensemble-select"
      />
      <span v-else class="ensemble-label tw:truncate tw:font-medium">
        {{ toLabel(selectedEnsembleId ?? '') }}
      </span>
      <NumberStepperField
        v-if="isNumericMembers"
        v-model="memberText"
        :label="t('ensembles.member')"
        :size="memberInputSize"
        :height="32"
        style="--number-stepper-field-height: var(--ui-control-height)"
        prefix="#"
        class="member-input"
        @step="stepMember"
        @blur="commitMemberText"
        @keydown="onMemberKeydown"
      />
      <UiSelect
        v-else
        v-model="memberIdValue"
        :items="memberItems"
        :aria-label="t('ensembles.member')"
        class="member-input member-select"
      />
      <span :class="listSubtitleClasses" :title="memberRangeLabel">
        {{ memberRangeLabel }}
      </span>
    </div>
  </InformationPanelRow>
</template>

<script setup lang="ts">
import type { Ensemble } from '@deltares/fews-wms-requests'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import NumberStepperField from '@/components/general/NumberStepperField.vue'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import {
  UiSelect,
  type UiSelectItem,
  type UiSelectValue,
} from '@/components/ui/select'
import InformationPanelRow from './InformationPanelRow.vue'
import { type EnsembleSelection, isWholeNumberMemberId } from '@/lib/ensemble'
import { toLabel } from '@/lib/utils/toLabel'

const { t } = useI18n()

interface Props {
  ensembles: Ensemble[]
}
const props = defineProps<Props>()

const selection = defineModel<EnsembleSelection | null>({ required: true })

const selectedEnsembleId = ref<string | null>(null)
const selectedEnsembleMemberId = ref<string | null>(null)

// Ensembles without members cannot be selected.
const selectableEnsembles = computed(() =>
  props.ensembles.filter((ensemble) => ensemble.ensembleMemberIds.length > 0),
)

const ensembleItems = computed<UiSelectItem[]>(() =>
  selectableEnsembles.value.map((ensemble) => ({
    value: ensemble.ensembleId,
    label: toLabel(ensemble.ensembleId),
  })),
)

// The selects allow no empty value: keep the current one instead
const ensembleIdValue = computed({
  get: () => selectedEnsembleId.value,
  set: (value: UiSelectValue) => {
    if (typeof value === 'string') selectedEnsembleId.value = value
  },
})

const selectedEnsemble = computed<Ensemble | null>(() => {
  if (selectedEnsembleId.value === null) return null
  const ensemble = props.ensembles.find(
    (ensemble) => ensemble.ensembleId === selectedEnsembleId.value,
  )
  return ensemble ?? null
})

const ensembleMemberIds = computed(() => {
  return selectedEnsemble.value?.ensembleMemberIds ?? []
})

const memberItems = computed<UiSelectItem[]>(() =>
  ensembleMemberIds.value.map((memberId) => ({
    value: memberId,
    label: memberId,
  })),
)

const memberIdValue = computed({
  get: () => selectedEnsembleMemberId.value,
  set: (value: UiSelectValue) => {
    if (typeof value === 'string') selectedEnsembleMemberId.value = value
  },
})

// Ensemble member IDs are usually integers, in which case we show a number
// input instead of a select.
const memberNumbers = computed(() =>
  ensembleMemberIds.value.map((memberId) =>
    isWholeNumberMemberId(memberId)
      ? Number.parseInt(memberId, 10)
      : Number.NaN,
  ),
)
const isNumericMembers = computed(
  () =>
    memberNumbers.value.length > 0 &&
    memberNumbers.value.every((memberNumber) => !Number.isNaN(memberNumber)),
)
// Fit the input to the longest member number, with room for the caret.
const memberInputSize = computed(
  () => Math.max(...memberNumbers.value.map((n) => String(n).length)) + 1,
)
const memberRange = computed(() => {
  if (isNumericMembers.value) {
    return `${Math.min(...memberNumbers.value)}–${Math.max(...memberNumbers.value)}`
  }
  const firstMemberId = ensembleMemberIds.value[0] ?? ''
  const lastMemberId = ensembleMemberIds.value.at(-1) ?? ''
  return `${firstMemberId}–${lastMemberId}`
})

const memberRangeLabel = computed(() =>
  t('ensembles.membersRange', { range: memberRange.value }),
)

const selectedEnsembleMemberNumber = computed<number | null>({
  get: () => {
    const index = ensembleMemberIds.value.indexOf(
      selectedEnsembleMemberId.value ?? '',
    )
    return memberNumbers.value[index] ?? null
  },
  set: (newNumber) => {
    const oldNumber = selectedEnsembleMemberNumber.value
    if (newNumber === null || oldNumber === null) return
    // Member numbers need not be contiguous, so pick the nearest existing
    // member in the direction of the change.
    const candidates =
      newNumber >= oldNumber
        ? memberNumbers.value.filter((number) => number >= newNumber)
        : memberNumbers.value.filter((number) => number <= newNumber)
    if (candidates.length === 0) return
    const nearest =
      newNumber >= oldNumber ? Math.min(...candidates) : Math.max(...candidates)
    const index = memberNumbers.value.indexOf(nearest)
    selectedEnsembleMemberId.value = ensembleMemberIds.value[index] ?? null
  },
})

// Text in the member input: the selected member, or the text being typed until
// it is committed on enter or blur.
const editedMemberText = ref<string | null>(null)
const memberText = computed<string>({
  get: () =>
    editedMemberText.value ?? String(selectedEnsembleMemberNumber.value ?? ''),
  set: (text) => {
    editedMemberText.value = text
  },
})

function stepMember(direction: 1 | -1) {
  editedMemberText.value = null
  const memberNumber = selectedEnsembleMemberNumber.value
  if (memberNumber === null) return
  selectedEnsembleMemberNumber.value = memberNumber + direction
}

function commitMemberText() {
  const text = memberText.value.trim()
  if (isWholeNumberMemberId(text)) {
    selectedEnsembleMemberNumber.value = Number.parseInt(text, 10)
  }
  // Show the actual member, e.g. after invalid input or a non-existent member.
  editedMemberText.value = null
}

function onMemberKeydown(e: KeyboardEvent) {
  if (e.key === 'Enter') {
    commitMemberText()
  } else if (e.key === 'Escape') {
    editedMemberText.value = null
  }
}

// Only update the model value when the selection has actually changed, to
// avoid triggering watchers (and layer reloads) on the model with an identical
// selection.
function updateSelection(ensembleId: string, ensembleMemberId: string) {
  if (
    selection.value?.ensembleId === ensembleId &&
    selection.value?.ensembleMemberId === ensembleMemberId
  ) {
    return
  }
  selection.value = { ensembleId, ensembleMemberId }
}

// Update the model value based on the select fields and vice versa.
watch(selectedEnsembleId, (newSelectedEnsembleId) => {
  if (newSelectedEnsembleId === null) return

  const firstEnsembleMemberId = ensembleMemberIds.value[0]
  if (firstEnsembleMemberId === undefined) {
    // This ensemble has no members, so it cannot be selected; revert the
    // select field to the ensemble that is actually selected.
    selectedEnsembleId.value = selection.value?.ensembleId ?? null
    return
  }

  // Check whether our current ensemble member ID exists in this ensemble, in
  // that case, preserve it.
  const oldMemberId = selectedEnsembleMemberId.value
  const hasOldMemberId =
    oldMemberId !== null && ensembleMemberIds.value.includes(oldMemberId)
  const newSelectedEnsembleMemberId = hasOldMemberId
    ? oldMemberId
    : firstEnsembleMemberId
  updateSelection(newSelectedEnsembleId, newSelectedEnsembleMemberId)
})
watch(selectedEnsembleMemberId, (newSelectedEnsembleMemberId) => {
  if (
    selectedEnsembleId.value === null ||
    newSelectedEnsembleMemberId === null
  ) {
    return
  }
  updateSelection(selectedEnsembleId.value, newSelectedEnsembleMemberId)
})

watch(
  selection,
  (newSelection) => {
    // Don't change the selected values if our new selection is null, it is e.g.
    // an incomplete selection while we are choosing member ID having selected
    // ensemble ID.
    if (newSelection === null) return

    if (newSelection.ensembleId !== selectedEnsembleId.value) {
      selectedEnsembleId.value = newSelection.ensembleId
    }
    if (newSelection.ensembleMemberId !== selectedEnsembleMemberId.value) {
      selectedEnsembleMemberId.value = newSelection.ensembleMemberId
    }
  },
  { immediate: true },
)
</script>

<style scoped>
.ensemble-select,
.ensemble-label {
  flex: 1 1 6rem;
  min-width: 0;
}

.member-input {
  flex: 0 0 auto;
}

.member-select {
  width: 130px;
}
</style>
