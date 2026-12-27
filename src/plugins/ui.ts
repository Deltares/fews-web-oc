import { configureUi } from '@/components/ui/config'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { getResourcesIconsUrl } from '@/lib/fews-config'
import { i18n } from '@/plugins/i18n'
import { useDensity } from '@/services/useDensity'
import { systemTimeAuthority } from '@/services/system-time'

/**
 * Connects src/components/ui to the locale, messages, display time zone, FEWS
 * time, density and FEWS icons of the WebOC. Micro frontends share the components
 * (@deltares/fews-web-oc-ui), so theirs follow as well.
 */
export function setupUi(): void {
  const { isTouch } = useDensity()
  const { t, te, locale } = i18n.global
  configureUi({
    locale,
    // Texts that the WebOC lacks have a default in the components
    translate: (key, params) => (te(key) ? t(key, params ?? {}) : undefined),
    timeZone: getDisplayTimeZone,
    now: () => systemTimeAuthority.now(),
    touch: isTouch,
    resourceIconUrl: getResourcesIconsUrl,
  })
}
