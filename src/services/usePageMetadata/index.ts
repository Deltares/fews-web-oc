import type { WebOcGeneralConfig } from '@deltares/fews-pi-requests'
import { toValue, watch, type MaybeRefOrGetter } from 'vue'

import { getResourcesStaticUrl } from '@/lib/fews-config'
import {
  brandingFavicon,
  DEFAULT_APP_NAME,
  useBranding,
} from '@/services/useBranding'

/**
 * The document title and favicon. The branding config wins over the title and
 * favicon of the FEWS config, so the login page and the WebOC agree.
 */
export function usePageMetadata(general: MaybeRefOrGetter<WebOcGeneralConfig>) {
  const { config: branding } = useBranding()

  watch(
    () => branding.value.appName ?? toValue(general).title,
    (title, oldTitle) => {
      if (title === undefined && oldTitle === undefined) return
      document.title = title ?? DEFAULT_APP_NAME
    },
    { immediate: true },
  )

  watch(
    () => {
      const favicon = toValue(general).icons?.favicon
      return (
        brandingFavicon() ??
        (favicon ? getResourcesStaticUrl(favicon).toString() : undefined)
      )
    },
    (faviconUrl) => {
      if (faviconUrl) {
        const currentFavicon = document.querySelector("link[rel='icon']")
        currentFavicon?.setAttribute('href', faviconUrl)
      }
    },
    { immediate: true },
  )
}
