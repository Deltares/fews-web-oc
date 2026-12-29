import type { WebOcGeneralConfig } from '@deltares/fews-pi-requests'
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'

import { getResourcesStaticUrl } from '@/lib/fews-config'
import { brandingFavicon, useBranding } from '@/services/useBranding'

interface PageMetadataOptions {
  /** What the page shows, see usePageName; undefined while it is not known */
  pageName?: MaybeRefOrGetter<string | undefined>
  /** Shown by another page: the title is only the name of the app */
  isEmbedded?: MaybeRefOrGetter<boolean>
}

/** The name of the app: the branding wins over the title of the FEWS config */
export function useAppTitle(general: MaybeRefOrGetter<WebOcGeneralConfig>) {
  const { config: branding, appName } = useBranding()
  return computed(
    () => branding.value.appName ?? toValue(general).title ?? appName.value,
  )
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
  const appTitle = useAppTitle(general)

  watch(
    () => {
      const page = toValue(isEmbedded) ? undefined : toValue(pageName)
      return page ? `${page} – ${appTitle.value}` : appTitle.value
    },
    (title) => {
      document.title = title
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
