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
          <!-- Two elements: where the bar gives the warning the colour of its
               text, that is the colour of this one, not of what is on it -->
          <span class="tw:inline-flex tw:rounded-full tw:bg-warning">
            <span
              class="tw:inline-flex tw:items-center tw:gap-1 tw:p-1 tw:text-on-warning"
              :class="!isShort && 'tw:lg:px-2'"
              data-name="connection-mark-content"
            >
              <UiIcon name="mdi-cloud-off-outline" size="sm" />
              <!-- A bar without room has the icon only -->
              <span
                aria-hidden="true"
                class="tw:tabular-nums tw:max-lg:hidden"
                :class="isShort && 'tw:hidden'"
                >{{ text }}</span
              >
              <span class="tw:sr-only">{{ text }}</span>
            </span>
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
import { useMutationObserver, useOnline } from '@vueuse/core'
import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import UiButton from '@/components/ui/button/UiButton.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import { toDisplayDateTime } from '@/lib/date/timeZone'
import { isFewsOnOtherOrigin } from '@/lib/requests/fewsRequests'
import { useBreakpoints } from '@/services/useBreakpoints'
import { useDisplayDateFormat } from '@/services/useDisplayDateFormat'
import { useSystemTimeStore } from '@/stores/systemTime'

const { t } = useI18n()
const { d } = useDisplayDateFormat()
const store = useSystemTimeStore()
const isOnline = useOnline()

const since = computed(() => store.noConnectionSince)
/** With the date when that was another day */
const time = computed(() => {
  if (!since.value) return ''
  const isSameDay = toDisplayDateTime(since.value).hasSame(
    toDisplayDateTime(store.systemTime),
    'day',
  )
  return d(since.value, isSameDay ? 'time' : 'shortDateTime')
})
// For another origin the browser does not tell a lost connection from a
// refused request, such as with an expired login, unless the network is gone
const text = computed(() => {
  const isUnsure = isOnline.value && isFewsOnOtherOrigin()
  const key = isUnsure ? 'connection.unreachable' : 'connection.lost'
  return t(key, { time: time.value })
})

// The text is only in the bar while the whole bar fits with it
const isShort = ref(false)
const mark = useTemplateRef('mark')
const bar = () => mark.value?.closest('header')

function isClipped(element: Element) {
  // Both are rounded, so they can differ by 1 px when all fits
  return element.scrollWidth - element.clientWidth > 1
}

async function fitText() {
  isShort.value = false
  await nextTick()
  const header = bar()
  if (!header) return
  const views = header.querySelector('.app-bar-node-controls')
  isShort.value = isClipped(header) || (!!views && isClipped(views))
}

const { width } = useBreakpoints()
watch([text, width], fitText, { flush: 'post' })
// What else is in the bar changes too, such as the views and the period
useMutationObserver(bar, fitText, {
  childList: true,
  characterData: true,
  subtree: true,
})

// Some screen readers need the region before its text changes
prepareAnnouncements(document)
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
