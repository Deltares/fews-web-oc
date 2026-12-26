<template>
  <ControlChip
    class="map-filter-label"
    :class="{
      'map-filter-label--warning': status.hiddenCrossings > 0,
      'map-filter-label--line': line,
    }"
    data-locations-bar
  >
    <MapControlPanel v-model:open="open" :label="t('mapFilters.title')">
      <template #activator="{ props: activatorProps }">
        <UiButton
          v-bind="activatorProps"
          ref="activator"
          size="sm"
          class="map-filter-label__button"
          :aria-label="fullText"
          :title="text === fullText ? undefined : fullText"
        >
          <UiIcon
            :name="status.hiddenCrossings > 0 ? 'mdi-alert' : 'mdi-filter'"
            :size="16"
          />
          <span v-if="text" class="map-filter-label__text tw:tabular-nums">{{
            text
          }}</span>
        </UiButton>
      </template>
      <div ref="panel" class="map-filter-label__panel">
        <div v-if="status.level" class="map-filter-label__cause">
          <span>{{
            hideOthers
              ? t('mapFilters.othersHidden', { level: levelText })
              : t('mapFilters.othersDimmed', { level: levelText })
          }}</span>
          <UiButton
            size="sm"
            variant="outlined"
            :aria-label="t('mapFilters.clearLevel')"
            @click="act(() => emit('clearLevel'))"
          >
            {{ t('mapFilters.clear') }}
          </UiButton>
        </div>
        <UiSwitch
          v-if="status.level"
          v-model="hideOthers"
          :label="t('mapFilters.hideOthers')"
          class="tw:py-1"
        />
        <div
          v-for="kind in status.kinds"
          :key="kind.id"
          class="map-filter-label__cause"
        >
          <span>{{
            withCrossings(
              t('mapFilters.kindOff', { name: kindName(kind.id) }),
              kind.crossings,
            )
          }}</span>
          <UiButton
            size="sm"
            variant="outlined"
            :aria-label="t('mapFilters.showNamed', { name: kindName(kind.id) })"
            @click="act(() => emit('showKind', kind.id))"
          >
            {{ t('mapFilters.show') }}
          </UiButton>
        </div>
        <div v-if="status.locationsOff" class="map-filter-label__cause">
          <span>{{
            withCrossings(
              t('mapFilters.locationsOff'),
              status.locationsOff.crossings,
            )
          }}</span>
          <UiButton
            size="sm"
            variant="outlined"
            :aria-label="t('search.showLocations')"
            @click="act(() => emit('showLocations'))"
          >
            {{ t('mapFilters.show') }}
          </UiButton>
        </div>
        <div v-if="status.outsideZoom.length" class="map-filter-label__cause">
          <span>{{
            withCrossings(
              t('mapFilters.outsideZoom'),
              status.outsideZoom.length,
            )
          }}</span>
          <UiButton
            size="sm"
            variant="outlined"
            @click="act(() => emit('zoom'))"
          >
            {{ t('mapFilters.zoom') }}
          </UiButton>
        </div>
        <UiButton
          size="sm"
          variant="outlined"
          class="tw:mt-1 tw:self-start"
          @click="act(() => emit('showAll'))"
        >
          {{ t('mapFilters.showAll') }}
        </UiButton>
      </div>
    </MapControlPanel>
    <UiButton
      v-if="line && status.hiddenCrossings > 0"
      size="sm"
      class="map-filter-label__show"
      :aria-label="t('mapFilters.showAll')"
      @click="act(() => emit('showAll'))"
    >
      {{ t('mapFilters.show') }}
    </UiButton>
    <UiIconButton
      v-if="clearable"
      icon="mdi-close"
      size="sm"
      class="map-filter-label__clear"
      :label="t('mapFilters.clearLevel')"
      @click="act(() => emit('clearLevel'))"
    />
  </ControlChip>
</template>

<script setup lang="ts">
/**
 * Says what the filters leave out of the map, for as long as they do. It is a
 * warning while a crossing is hidden, which nothing but showing it takes away.
 * Its panel has a line for each cause, with a button that undoes it.
 */
import { nextTick, ref, useTemplateRef } from 'vue'
import { useI18n } from 'vue-i18n'
import MapControlPanel from '@/components/map/MapControlPanel.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import { UiSwitch } from '@/components/ui/field'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import ControlChip from '@/components/wms/ControlChip.vue'
import type { MapFilterStatus } from '@/lib/map'

interface Props {
  status: MapFilterStatus
  /** All there is to say, for screen readers */
  fullText: string
  /** What there is room for */
  text: string
  levelText: string
  /** Whether there is room for the button that clears the level */
  clearable: boolean
  /** On a line of its own, with room for the button that shows all again */
  line?: boolean
  kindNames: ReadonlyMap<string, string>
}

const props = defineProps<Props>()
const hideOthers = defineModel<boolean>('hideOthers', { required: true })
const emit = defineEmits<{
  clearLevel: []
  showKind: [id: string]
  showLocations: []
  zoom: []
  showAll: []
}>()

const { t } = useI18n()
const open = ref(false)
const panel = useTemplateRef('panel')
const activator = useTemplateRef('activator')

function kindName(id: string): string {
  return props.kindNames.get(id) ?? id
}

function withCrossings(cause: string, count: number): string {
  if (count === 0) return cause
  return t('mapFilters.withCrossings', { cause, count }, count)
}

/** The button goes with what it undoes, so the focus goes on to the next one */
async function act(undo: () => void) {
  const button = document.activeElement
  undo()
  await nextTick()
  await nextTick()
  if (button?.isConnected && document.activeElement === button) return
  const next =
    panel.value?.querySelector<HTMLElement>('button') ??
    (activator.value?.$el as HTMLElement | undefined)
  // Without one the label is gone, see LocationsMapBar
  if (next?.isConnected) next.focus()
}
</script>

<style scoped>
/* Global: the chip puts its class on an element inside its root */
:global(.map-filter-label--warning) {
  background-color: color-mix(
    in srgb,
    var(--ui-warning) 20%,
    var(--ui-surface)
  ) !important;
  box-shadow: inset 0 0 0 1px var(--ui-warning) !important;
  border-radius: var(--ui-radius-control);
}

.map-filter-label--warning .map-filter-label__button {
  font-weight: 600;
}

.map-filter-label__button {
  color: var(--ui-on-surface);
}

/* A fieldset does not centre what is lower than its own minimum height */
.map-filter-label__button,
.map-filter-label__clear {
  height: var(--ui-control-height);
}

.map-filter-label__show {
  height: var(--ui-control-height);
  color: var(--ui-on-surface);
  font-weight: 700;
}

/* The text is never cut off: it takes more lines, and Show goes below it when
   not even its longest word fits next to that */
:global(.map-filter-label--line) {
  flex-wrap: wrap;
}

.map-filter-label--line .map-filter-label__button {
  flex: 1 1 0;
  min-width: min-content;
  height: auto;
  min-height: var(--ui-control-height);
  padding-block: 4px;
}

.map-filter-label--line .map-filter-label__text {
  line-height: 1.25;
  text-align: start;
  white-space: normal;
}

.map-filter-label--line .map-filter-label__show {
  margin-inline-start: auto;
}

.map-filter-label__panel {
  display: flex;
  flex-direction: column;
  padding: 8px 12px;
}

.map-filter-label__cause {
  display: flex;
  align-items: center;
  gap: 8px;
  padding-block: 2px;
}

.map-filter-label__cause > span {
  flex: 1;
  min-width: 0;
  overflow-wrap: anywhere;
}
</style>
