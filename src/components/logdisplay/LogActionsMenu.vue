<template>
  <UiMenu>
    <MenuTrigger>
      <template #render="{ props: triggerProps }">
        <UiIconButton
          v-bind="triggerProps"
          :size="size"
          icon="mdi-dots-horizontal"
          :label="t('logDisplay.actions')"
        />
      </template>
    </MenuTrigger>
    <UiMenuContent>
      <MenuItem v-if="log.topologyNodeId">
        <template #render="{ props: itemProps }">
          <a
            v-bind="itemProps"
            :href="nodeHref"
            :class="menuItemClasses"
            class="tw:no-underline tw:text-inherit"
            @click="goToNode"
          >
            <UiIcon name="mdi-link-variant" />
            {{ t('logDisplay.goToNode') }}
          </a>
        </template>
      </MenuItem>
      <slot />
      <UiMenuItem
        v-for="dissemination in disseminations"
        :key="dissemination.id"
        :disabled="isDisabled(dissemination)"
        @select="ask(dissemination)"
      >
        <UiProgressCircular
          v-if="statusOf(dissemination)?.isLoading"
          indeterminate
          :width="2"
        />
        <UiIcon v-else-if="dissemination.iconId" :name="dissemination.iconId" />
        {{ dissemination.description }}
      </UiMenuItem>
    </UiMenuContent>
  </UiMenu>

  <!-- Not in the menu, which closes when an item is chosen -->
  <UiDialog
    v-model:open="isDialogOpen"
    :title="active?.description"
    :fullscreen="false"
    max-width="400px"
  >
    {{ t('logDisplay.disseminateConfirmation') }}
    <template #actions>
      <UiButton @click="isDialogOpen = false">{{
        t('common.cancel')
      }}</UiButton>
      <UiButton variant="filled" @click="confirm">{{
        t('logDisplay.confirm')
      }}</UiButton>
    </template>
  </UiDialog>
</template>

<script setup lang="ts">
/**
 * The actions of a log message: go to its node, the items in the slot, and
 * the disseminations, which ask for confirmation.
 */
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { MenuItem, MenuTrigger } from '@ui-sdk/vue/menu'
import type { LogDisplayDisseminationAction } from '@deltares/fews-pi-requests'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiDialog from '@/components/ui/dialog/UiDialog.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiMenu, UiMenuContent, UiMenuItem } from '@/components/ui/menu'
import { menuItemClasses } from '@/components/ui/menu/classes'
import UiProgressCircular from '@/components/ui/progress/UiProgressCircular.vue'
import {
  getLogDisseminationKey,
  logToRoute,
  type LogActionEmit,
  type LogDisseminationStatus,
  type LogMessage,
} from '@/lib/log'

const { t } = useI18n()

interface Props {
  log: LogMessage
  disseminations: LogDisplayDisseminationAction[]
  disseminationStatus: Record<string, LogDisseminationStatus>
  size?: 'md' | 'sm'
}
const props = withDefaults(defineProps<Props>(), { size: 'md' })
const emit = defineEmits<Pick<LogActionEmit, 'disseminateLog'>>()

const router = useRouter()
const nodeHref = computed(() => router.resolve(logToRoute(props.log)).href)

// Navigate in the app, unless the user asks for a new tab
function goToNode(event: MouseEvent) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  router.push(logToRoute(props.log))
}

const isDialogOpen = ref(false)
const active = ref<LogDisplayDisseminationAction>()

function statusOf(dissemination: LogDisplayDisseminationAction) {
  return props.disseminationStatus[
    getLogDisseminationKey(props.log, dissemination)
  ]
}

function isDisabled(dissemination: LogDisplayDisseminationAction): boolean {
  const status = statusOf(dissemination)
  return !!status?.success || !!status?.isLoading
}

function ask(dissemination: LogDisplayDisseminationAction) {
  active.value = dissemination
  isDialogOpen.value = true
}

function confirm() {
  isDialogOpen.value = false
  if (active.value) emit('disseminateLog', props.log, active.value)
}
</script>
