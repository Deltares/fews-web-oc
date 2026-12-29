import { useI18n } from 'vue-i18n'
import type { ComponentType } from '@/lib/topology/component'

/** The name of a view of a node, as on its tab, in the language of the user */
export function useViewName(): (type: ComponentType) => string {
  const { t } = useI18n()
  return (type) => t(`layout.viewNames.${type}`)
}
