<template>
  <div v-if="isSupported">
    <div class="tw:flex tw:items-center tw:gap-2 tw:px-4 tw:py-3">
      <UiIcon name="mdi-puzzle-outline" size="1.5em" class="tw:me-1" />

      <span>{{ t('microFrontend.title') }}</span>

      <UiSpacer />

      <span v-if="remotes.length > 0" class="tw:text-xs tw:text-(--ui-muted)">
        {{
          lastChecked
            ? toDisplayLocaleString(lastChecked, timeOfDayOptions)
            : t('microFrontend.never')
        }}
      </span>

      <UiIconButton
        v-if="remotes.length > 0"
        icon="mdi-refresh"
        :label="t('microFrontend.refresh')"
        size="sm"
        :loading="isChecking"
        @click="checkAllRemotes"
      />
    </div>

    <ul class="tw:m-0 tw:list-none tw:p-0">
      <li v-for="remote in remotes" :key="remote.name" class="tw:px-4 tw:py-3">
        <div class="tw:flex tw:items-center tw:gap-3">
          <UiIcon
            :name="statusIcon(statuses[remote.name])"
            :color="statusColor(statuses[remote.name]) ?? 'muted'"
            size="sm"
            :class="{ 'mdi-spin': statuses[remote.name] === 'checking' }"
          />

          <span>
            {{ remote.name }}
          </span>

          <UiSpacer />

          <span
            v-if="responseTimes[remote.name] !== undefined"
            class="tw:text-xs tw:text-(--ui-muted)"
          >
            {{ responseTimes[remote.name] }} ms
          </span>

          <UiChip :color="statusColor(statuses[remote.name]) ?? 'neutral'">
            {{ statusLabel(statuses[remote.name]) }}
          </UiChip>
        </div>

        <div class="tw:ms-8 tw:mt-2">
          <a :href="getRemoteEntryUrl(remote.entry)" target="_blank">
            {{ remote.entry }}
          </a>
        </div>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { systemTimeAuthority } from '@/services/system-time'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import { computed, onMounted, ref } from 'vue'
import { useMicroFrontEnd } from '@/composables/useMicroFrontEnd'
import type { MicroFrontendRemote } from '@/lib/moduleFederation/types'
import { toDisplayLocaleString } from '@/lib/date/timeZone'

// The options of Date.toLocaleTimeString
const timeOfDayOptions: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
}

type RemoteStatus = 'unknown' | 'checking' | 'up' | 'down'

const { t } = useI18n()
const statuses = ref<Record<string, RemoteStatus>>({})
const responseTimes = ref<Record<string, number>>({})
const isChecking = ref(false)
const lastChecked = ref<Date | null>(null)
const { isSupported, getRemotes } = useMicroFrontEnd()

const remotes = computed(() => {
  return getRemotes()
})

// A colour token; unknown has none
function statusColor(
  status: RemoteStatus | undefined,
): 'success' | 'error' | 'warning' | undefined {
  switch (status) {
    case 'up':
      return 'success'
    case 'down':
      return 'error'
    case 'checking':
      return 'warning'
    default:
      return undefined
  }
}

function statusIcon(status: RemoteStatus | undefined): string {
  switch (status) {
    case 'up':
      return 'mdi-check-circle'
    case 'down':
      return 'mdi-close-circle'
    case 'checking':
      return 'mdi-loading'
    default:
      return 'mdi-help-circle'
  }
}

function statusLabel(status: RemoteStatus | undefined): string {
  switch (status) {
    case 'up':
      return t('microFrontend.status.up')
    case 'down':
      return t('microFrontend.status.down')
    case 'checking':
      return t('microFrontend.status.checking')
    default:
      return t('microFrontend.status.unknown')
  }
}

function getRemoteEntryUrl(url: string): string {
  return url
}

async function checkRemote(remote: MicroFrontendRemote): Promise<void> {
  const url = getRemoteEntryUrl(remote.entry)
  const start = performance.now()

  statuses.value[remote.name] = 'checking'
  delete responseTimes.value[remote.name]

  try {
    const response = await fetch(url, {
      method: 'HEAD',
      cache: 'no-store',
    })

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    statuses.value[remote.name] = 'up'
    responseTimes.value[remote.name] = Math.round(performance.now() - start)
  } catch {
    statuses.value[remote.name] = 'down'
  }
}

async function checkAllRemotes(): Promise<void> {
  isChecking.value = true

  try {
    await Promise.all(remotes.value.map(checkRemote))
    lastChecked.value = systemTimeAuthority.now()
  } finally {
    isChecking.value = false
  }
}

onMounted(() => {
  if (remotes.value.length > 0) return checkAllRemotes()
})
</script>
