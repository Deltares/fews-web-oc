import type { WebOcGeneralConfig } from '@deltares/fews-pi-requests'
import { toValue, watch, type MaybeRefOrGetter } from 'vue'

import { getResourcesStaticUrl } from '@/lib/fews-config'
import { brandingFavicon, useBranding } from '@/services/useBranding'

interface PageMetadataOptions {
  /** What the page shows, see usePageName; undefined while it is not known */
  pageName?: MaybeRefOrGetter<string | undefined>
  /** Inside another page, which keeps its own title */
  isEmbedded?: MaybeRefOrGetter<boolean>
}

/**
 * The document title and favicon. The title starts with what the page shows,
 * so browser tabs can be told apart. The branding config wins over the title
 * and favicon of the FEWS config, so the login page and the WebOC agree.
 */
export function usePageMetadata(
  general: MaybeRefOrGetter<WebOcGeneralConfig>,
  { pageName, isEmbedded = false }: PageMetadataOptions = {},
) {
  const { config: branding, appName: defaultAppName } = useBranding()

  watch(
    () => {
      if (toValue(isEmbedded)) return undefined
      const appName =
        branding.value.appName ?? toValue(general).title ?? defaultAppName.value
      const page = toValue(pageName)
      return page ? `${page} – ${appName}` : appName
    },
    (title) => {
      if (title !== undefined) document.title = title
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
