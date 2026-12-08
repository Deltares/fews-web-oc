import { h, type FunctionalComponent } from 'vue'
import type { IconProps, IconSet } from 'vuetify'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { toResourceIcon } from '@/lib/icons'

/**
 * The `fews` Vuetify icon set: `fews:<resource>` in a Vuetify icon prop
 * (`prepend-icon`, `append-icon`, `<v-btn icon>`, …) renders a UiIcon, so
 * resource icons have one implementation. Remove with Vuetify.
 *
 * Vuetify passes the part after `fews:` as `icon`, and its own classes
 * (v-icon, the size class), style and ARIA attributes, which fall through to
 * UiIcon's root. UiIcon leaves the size to those classes (`inherit`).
 */
const ResourceIconSetIcon: FunctionalComponent<IconProps> = (props) =>
  h(UiIcon, {
    name: typeof props.icon === 'string' ? toResourceIcon(props.icon) : '',
    size: 'inherit',
  })
// Declared, so all other attributes fall through and `tag` (always 'i')
// does not become one
ResourceIconSetIcon.props = ['icon', 'tag', 'disabled']

export const resourceIconSet: IconSet = { component: ResourceIconSetIcon }
