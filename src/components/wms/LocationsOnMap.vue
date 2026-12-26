<template>
  <UiDivider v-if="rows.length > 0" class="tw:my-2" />
  <UiList v-if="rows.length > 0" nav :aria-label="t('locationCard.onMap')">
    <UiListSubheader>{{ t('locationCard.onMap') }}</UiListSubheader>
    <UiListItem
      v-for="{ id, text } in rows"
      :key="id"
      :title="text.name"
      :subtitle="text.level?.name"
      @focus="onFocus($event, id)"
      @blur="emit('point', undefined)"
      @click="onPress(id)"
    />
    <UiListItem v-if="rest > 0">
      <span :class="listSubtitleClasses">{{
        t('locationCard.more', rest)
      }}</span>
    </UiListItem>
  </UiList>
</template>

<script setup lang="ts">
/**
 * The locations on the part of the map that is shown when the list opens, for
 * who cannot point at them: the keyboard on a row shows the card at the
 * location, and Enter does what a click on it does.
 */
import type { Location } from '@deltares/fews-pi-requests'
import type { FeatureCollection, Geometry } from 'geojson'
import { computed, onBeforeUnmount } from 'vue'
import { useI18n } from 'vue-i18n'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import { UiList, UiListItem, UiListSubheader } from '@/components/ui/list'
import { listSubtitleClasses } from '@/components/ui/list/classes'
import { getGeometryBounds, isInView } from '@/lib/map/extent'
import type { ThresholdKey } from '@/lib/thresholds/thresholdKey'
import { useLocationCard } from '@/services/useLocationCard'
import { useMap } from '@/services/useMap'

const MAX_ROWS = 50

const props = defineProps<{
  geojson: FeatureCollection<Geometry, Location>
  /** The locations that are drawn */
  drawnIds?: ReadonlySet<string>
  thresholdKey?: ThresholdKey
  /** Whether a click on a location opens its chart */
  canOpen: boolean
}>()
const emit = defineEmits<{
  point: [locationId: string | undefined]
  open: [locationId: string]
  /** Pressed, where a location has no chart to open */
  show: [locationId: string]
}>()

const { t } = useI18n()
const { map } = useMap()
const { textOf } = useLocationCard(() => props.thresholdKey)

// The rows stay when the map moves to show the location of one of them
const view = map?.getBounds()

const inView = computed(() =>
  props.geojson.features
    .filter(({ geometry, properties }) => {
      if (!view || !props.drawnIds?.has(properties.locationId)) return false
      const box = getGeometryBounds(geometry)
      return !!box && isInView(view, box)
    })
    .map(({ properties }) => properties),
)
const rows = computed(() => {
  const nameOf = (location: Location) =>
    location.locationName ?? location.locationId
  // The highest level first, as in the overview
  return [...inView.value]
    .sort(
      (a, b) =>
        (b.thresholdSeverity ?? 0) - (a.thresholdSeverity ?? 0) ||
        nameOf(a).localeCompare(nameOf(b)),
    )
    .slice(0, MAX_ROWS)
    .map((location) => ({ id: location.locationId, text: textOf(location) }))
})
const rest = computed(() => inView.value.length - rows.value.length)

function onFocus({ target }: FocusEvent, id: string) {
  // Not for who presses a row
  if (target instanceof Element && target.matches(':focus-visible')) {
    emit('point', id)
  }
}
function onPress(id: string) {
  if (props.canOpen) emit('open', id)
  else emit('show', id)
}
onBeforeUnmount(() => emit('point', undefined))
</script>
