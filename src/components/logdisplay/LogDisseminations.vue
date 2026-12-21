<template>
  <template v-for="dissemination in disseminations" :key="dissemination.id">
    <UiDialog
      :open="activeId === dissemination.id"
      @update:open="activeId = $event ? dissemination.id : undefined"
      :title="dissemination.description"
    >
      <template #activator="{ props }">
        <UiListItem
          v-bind="props"
          :prepend-icon="dissemination.iconId"
          :title="dissemination.description"
          :disabled="isDisseminationDisabled(dissemination)"
        >
          <template v-if="isDisseminationLoading(dissemination)" #prepend>
            <div class="tw:inline-flex">
              <UiProgressCircular indeterminate :width="2" />
            </div>
          </template>
        </UiListItem>
      </template>
      <UiCardText> Are you sure you want to disseminate this log? </UiCardText>
      <UiCardActions>
        <UiButton @click="activeId = undefined">Cancel</UiButton>
        <UiButton
          @click="
            () => {
              emit('disseminateLog', log, dissemination)
              activeId = undefined
            }
          "
        >
          Confirm
        </UiButton>
      </UiCardActions>
    </UiDialog>
  </template>
</template>

<script setup lang="ts">
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiCardActions from '@/components/ui/card/UiCardActions.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { ref } from 'vue'

import {
  getLogDisseminationKey,
  type LogActionEmit,
  type LogDisseminationStatus,
  type LogMessage,
} from '@/lib/log'
import type { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'

interface Props {
  log: LogMessage
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
}

const props = defineProps<Props>()
const activeId = ref<string>()

const emit = defineEmits<LogActionEmit>()

function isDisseminationLoading(
  dissemination: LogDisplayDisseminationAction,
): boolean {
  const key = getLogDisseminationKey(props.log, dissemination)
  return props.disseminationStatus[key]?.isLoading ?? false
}

function isDisseminationDisabled(
  dissemination: LogDisplayDisseminationAction,
): boolean {
  const key = getLogDisseminationKey(props.log, dissemination)
  const success = props.disseminationStatus[key]?.success ?? false
  const isLoading = props.disseminationStatus[key]?.isLoading ?? false
  return success || isLoading
}
</script>
