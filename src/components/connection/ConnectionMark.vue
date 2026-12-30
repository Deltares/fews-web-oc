<template>
  <!-- The mark goes with the focus in it, so look before it does -->
  <div v-if="since" ref="mark" class="tw:flex tw:items-center">
    <UiPopover :title="text" align="end" max-width="18rem">
      <template #activator="{ props: activatorProps }">
        <UiButton
          v-bind="activatorProps"
          class="tw:px-1!"
          :title="text"
          data-testid="connection-mark"
        >
          <span
            class="tw:inline-flex tw:items-center tw:gap-1 tw:rounded-full tw:bg-warning tw:p-1 tw:text-on-warning tw:lg:px-2"
          >
            <UiIcon name="mdi-cloud-off-outline" size="sm" />
            <!-- A narrow bar has room for the icon only -->
            <span class="tw:tabular-nums tw:max-lg:sr-only">{{ text }}</span>
          </span>
        </UiButton>
      </template>
      <p class="tw:m-0 tw:mb-3">{{ t('connection.explanation') }}</p>
      <UiButton variant="tonal" @click="store.checkConnection()">
        {{ t('connection.retry') }}
      </UiButton>
    </UiPopover>
  </div>
</template>

<script setup lang="ts">
/**
 * The mark in the app bar while FEWS cannot be reached: what is on screen is
 * not renewed, however current it may look.
 */
import { announce, prepareAnnouncements } from '@ui-sdk/core'
import { computed, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useSystemTimeStore } from '@/stores/systemTime'

const { t } = useI18n()
const { d } = useDisplayDateFormat()
const store = useSystemTimeStore()

const since = computed(() => store.noConnectionSince)
/** With the date when that was another day */
const text = computed(() => {
  if (!since.value) return ''
  const isSameDay = toDisplayDateTime(since.value).hasSame(
    toDisplayDateTime(store.systemTime),
    'day',
  )
  return t('connection.lost', {
    time: d(since.value, isSameDay ? 'time' : 'shortDateTime'),
  })
})

// Some screen readers need the region before its text changes
prepareAnnouncements(document)
const mark = useTemplateRef('mark')
watch(
  () => !!since.value,
  (isLost) => {
    announce(isLost ? text.value : t('connection.restored'))
    if (!isLost && mark.value?.contains(document.activeElement)) {
      const main = document.getElementById('main')
      main?.setAttribute('tabindex', '-1')
      main?.focus({ preventScroll: true })
    }
  },
)
</script>
