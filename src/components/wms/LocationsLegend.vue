<template>
  <UiList :aria-label="t('search.locationsLegend')">
    <li v-for="{ kind, name } in kinds" :key="kind.id">
      <button
        type="button"
        class="locations-legend__kind"
        :aria-pressed="isShown(kind.id)"
        @click="toggle(kind.id)"
      >
        <UiIcon
          :name="isShown(kind.id) ? 'mdi-eye-outline' : 'mdi-eye-off-outline'"
          size="sm"
        />
        <span class="locations-legend__icon">
          <LocationKindIcon :kind="kind" :isDark="isDark" />
        </span>
        <span class="locations-legend__title">{{ name }}</span>
      </button>
    </li>
  </UiList>
</template>

<script setup lang="ts">
/** The kinds of locations with their names, to switch each on or off */
import { useI18n } from 'vue-i18n'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import { UiList } from '@/components/ui/list'
import LocationKindIcon from '@/components/wms/LocationKindIcon.vue'
import type { LocationKind } from '@/lib/map'

defineProps<{
  kinds: { kind: LocationKind; name: string }[]
  isDark: boolean
}>()
const hiddenKinds = defineModel<string[]>('hiddenKinds', { required: true })
const { t } = useI18n()

function isShown(id: string): boolean {
  return !hiddenKinds.value.includes(id)
}

function toggle(id: string): void {
  hiddenKinds.value = isShown(id)
    ? [...hiddenKinds.value, id]
    : hiddenKinds.value.filter((hidden) => hidden !== id)
}
</script>

<style scoped>
/* A list row (src/components/ui/list/classes.ts) that toggles the kind */
.locations-legend__kind {
  display: flex;
  width: 100%;
  min-width: 0;
  min-height: var(--ui-item-height);
  align-items: center;
  gap: 8px;
  padding: 4px var(--ui-control-px);
  border: 0;
  border-radius: max(0px, calc(var(--ui-radius-container) - 2px));
  background: transparent;
  color: var(--ui-on-surface);
  font: inherit;
  text-align: start;
  cursor: pointer;
}

@media (hover: hover) {
  .locations-legend__kind:hover {
    background-color: var(--ui-hover);
  }
}

.locations-legend__kind:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: calc(-1 * var(--ui-ring-width));
}

.locations-legend__kind[aria-pressed='false'] {
  color: var(--ui-muted);
}

.locations-legend__icon {
  display: inline-flex;
  flex-shrink: 0;
}

.locations-legend__kind[aria-pressed='false'] .locations-legend__icon {
  opacity: 0.5;
}

.locations-legend__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.locations-legend__kind[aria-pressed='false'] .locations-legend__title {
  text-decoration: line-through;
}
</style>
