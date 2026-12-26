import { defineComponent, h, ref } from 'vue'
import { configManager } from '@/services/application-config'
import type { LocationKind } from '@/lib/map'
import LocationsLegend from './LocationsLegend.vue'

const kinds: LocationKind[] = [
  {
    id: 'station',
    groupName: 'Stations',
    label: 'Stations',
    iconName: 'station.svg',
    geometry: 'points',
  },
  { id: 'point', groupName: 'Points', label: 'Points', geometry: 'points' },
  { id: 'area', groupName: 'Areas', label: 'Areas', geometry: 'areas' },
  { id: 'line', groupName: 'Lines', label: 'Lines', geometry: 'lines' },
]

export const MixedIcons = defineComponent(() => {
  configManager.update({
    VITE_FEWS_WEBSERVICES_URL: `${window.location.origin}/test-fews`,
  })
  const hiddenKinds = ref(['line'])
  return () =>
    h('div', { style: 'width: 280px' }, [
      h(LocationsLegend, {
        kinds: kinds.map((kind) => ({ kind, name: kind.groupName! })),
        hiddenKinds: hiddenKinds.value,
        'onUpdate:hiddenKinds': (ids: string[]) => (hiddenKinds.value = ids),
        isDark: false,
      }),
    ])
})
