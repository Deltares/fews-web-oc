import {
  datesFromPeriod,
  SsdWebserviceProvider,
  type SsdGetCapabilitiesResponse,
  type SsdDisplayPanel,
} from '@deltares/fews-ssd-requests'
import { computed, ref, shallowRef, toValue, watchEffect } from 'vue'
import { absoluteUrl } from '../../lib/utils/absoluteUrl.ts'
import type { MaybeRefOrGetter, Ref } from 'vue'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import {
  useRefreshCoordinator,
  type RefreshPolicy,
} from '@/services/useRefreshCoordinator'

export interface UseSsdCapabilitiesReturn {
  error: Ref<string | undefined>
  capabilities: Ref<SsdGetCapabilitiesResponse | undefined>
  isReady: Ref<boolean>
  isLoading: Ref<boolean>
  panel: Ref<SsdDisplayPanel | undefined>
  dates: Ref<Date[]>
  /** Loads the list again, for who asks for it */
  reload: () => Promise<void>
}

/** Then the list of drawings has failed, instead of loading for ever */
const LIST_TIMEOUT_MS = 60_000

const refreshOptions = {
  policies: [
    'onSystemTick',
    'onInterval',
    'onVisibilityResume',
  ] satisfies RefreshPolicy[],
  intervalMs: 1000 * 60 * 5, // 5 minutes
}

function findPanel(
  capabilities: SsdGetCapabilitiesResponse,
  name: string,
): SsdDisplayPanel | undefined {
  return capabilities.displayGroups
    .flatMap((g) => g.displayPanels)
    .find((p) => {
      return p.name === name
    })
}

export function useSsdCapabilities(
  baseUrl: string,
  panelId: MaybeRefOrGetter<string>,
): UseSsdCapabilitiesReturn {
  const isReady = ref(false)
  const isLoading = ref(false)
  const capabilities = ref<SsdGetCapabilitiesResponse>()
  const error = shallowRef<string | undefined>(undefined)
  const panel = ref<SsdDisplayPanel>()
  const dates = ref<Date[]>([])

  function reset() {
    panel.value = undefined
    dates.value = []
  }

  async function loadCapabilities(): Promise<void> {
    isLoading.value = true
    isReady.value = false

    const controller = new AbortController()
    const ssdProvider = new SsdWebserviceProvider(baseUrl, {
      transformRequestFn: createTransformRequestFn({ controller }),
    })
    let timer: ReturnType<typeof setTimeout> | undefined
    const isLate = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error('No answer in time'))
        controller.abort()
      }, LIST_TIMEOUT_MS)
    })

    try {
      capabilities.value = await Promise.race([
        ssdProvider.getCapabilities(),
        isLate,
      ])
      error.value = undefined
    } catch {
      error.value = 'error-loading'
    } finally {
      clearTimeout(timer)
      isLoading.value = false
      isReady.value = true
    }
  }

  useRefreshCoordinator(loadCapabilities, {
    ...refreshOptions,
    immediateCallback: true,
  })

  watchEffect(() => {
    const panelIdValue = toValue(panelId)
    const capabilitiesValue = capabilities.value

    if (!capabilitiesValue) {
      reset()
      return
    }

    // Find the panel by ID in the capabilities.
    panel.value = findPanel(capabilitiesValue, panelIdValue)

    if (!panel.value) {
      reset()
      return
    }

    // Update the available dates for this display. Those of the panel before
    // it are not for a panel without dates.
    const period = panel.value.dimension?.period
    if (period) {
      // The steps of the slider are searched, so they must ascend
      dates.value = datesFromPeriod(period).sort(
        (first, second) => first.getTime() - second.getTime(),
      )
    } else if (dates.value.length > 0) {
      dates.value = []
    }
  })

  return {
    capabilities,
    isReady,
    isLoading,
    error,
    panel,
    dates,
    reload: loadCapabilities,
  }
}

export function useSsd(
  baseUrl: string,
  panelId: MaybeRefOrGetter<string>,
  time: MaybeRefOrGetter<string>,
) {
  const src = computed(() => {
    const panelIdValue = toValue(panelId)

    // Update the source URL based on the found panel.
    let sourceUrl = absoluteUrl(
      `${baseUrl}/ssd?request=GetDisplay&ssd=${panelIdValue}`,
    ).toString()
    // If specified, add a time value.
    const timeValue = toValue(time)
    if (timeValue) sourceUrl += `&time=${timeValue}`

    return sourceUrl
  })

  return { src }
}
