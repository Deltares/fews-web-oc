<template>
  <UiList :aria-label="t('search.locationsLegend')">
    <li
      v-for="item in itemGroups"
      :key="item.groupName ?? defaultIconValue"
      class="locations-legend__row"
    >
      <button
        type="button"
        class="locations-legend__group"
        :class="{
          'locations-legend__group--deselected': !isGroupSelected(item),
        }"
        :aria-pressed="isGroupSelected(item)"
        @click="toggleAll(item)"
      >
        <UiIcon
          v-if="item.iconName"
          :name="toResourceIcon(item.iconName)"
          :size="16"
          class="location-icon"
          :class="{
            'location-icon-selected': isGroupSelected(item),
          }"
        />
        <LocationGeometryIcon
          v-else
          class="location-icon"
          :class="{
            'location-icon-selected': isGroupSelected(item),
          }"
          :hasPointFeatures="item.hasPointFeatures"
          :hasNonPointFeatures="item.hasNonPointFeatures"
          :isDark="isDark"
        />
        <span class="locations-legend__title">
          {{ item.groupName ?? t('search.otherLocations') }}
        </span>
      </button>
      <span class="locations-legend__categories">
        <UiButton
          v-for="category in item.categories"
          v-show="item.categories.length > 1"
          :key="category.value"
          size="sm"
          class="location-icon locations-legend__category"
          :class="{
            'location-icon-selected': isSelected(category.value),
          }"
          :aria-pressed="isSelected(category.value)"
          @click="toggleItem(category.value)"
        >
          <LocationGeometryIcon
            v-if="!category.isPointCategory"
            :hasPointFeatures="false"
            :hasNonPointFeatures="true"
            :isDark="isDark"
          />
          <UiIcon
            v-else-if="category.thresholdIconName"
            :name="toResourceIcon(category.thresholdIconName)"
            :size="16"
            :label="`${item.groupName ?? t('search.otherLocations')} - threshold`"
          />
          <svg
            v-else
            class="empty-threshold-icon"
            viewBox="0 0 16 16"
            width="16"
            height="16"
            aria-hidden="true"
          >
            <defs>
              <pattern
                id="no-threshold-pattern"
                x="0"
                y="0"
                width="8"
                height="8"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 8L8 0M-2 2L2 -2M6 10L10 6"
                  stroke="#64748b"
                  stroke-width="3"
                  fill="none"
                  stroke-linecap="square"
                />
              </pattern>
            </defs>
            <circle
              cx="8"
              cy="8"
              r="7"
              fill="url(#no-threshold-pattern)"
              stroke="currentColor"
              stroke-width="1.5"
            />
          </svg>
        </UiButton>
      </span>
    </li>
  </UiList>
</template>

<script setup lang="ts">
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import { UiList } from '@/components/ui/list'
import { computed } from 'vue'
import { toResourceIcon } from '@/lib/icons'
import { useI18n } from 'vue-i18n'
import LocationGeometryIcon from '@/components/wms/locations/LocationGeometryIcon.vue'
import { getLocationGroupName } from '@/lib/map/locations'

type LegendItem = {
  category: string
  iconLabel?: string
  iconName?: string
  thresholdIconName?: string
  value: string
  isPointCategory: boolean
  hasPointFeatures: boolean
  hasNonPointFeatures: boolean
}

type LegendItemGroup = {
  groupName?: string
  iconName?: string
  categories: LegendItem[]
  hasPointFeatures: boolean
  hasNonPointFeatures: boolean
}

const { t } = useI18n()

defineProps<{ isDark: boolean }>()

const items = defineModel<LegendItem[]>('items', { required: true })
const modelValue = defineModel<string[]>({
  default: () => [],
})
const defaultIconValue = '__default-location-icon__'

const itemGroups = computed(() => {
  const groupedByName = new Map<string | undefined, LegendItemGroup>()

  items.value.forEach((item) => {
    const groupName = getLocationGroupName(item)
    const group = groupedByName.get(groupName)
    if (group) {
      group.categories.push(item)
      return
    }

    groupedByName.set(groupName, {
      groupName,
      categories: [item],
      hasPointFeatures: item.hasPointFeatures,
      hasNonPointFeatures: item.hasNonPointFeatures,
    })
  })

  groupedByName.forEach((group) => {
    group.iconName = group.categories.find(
      (category) => category.isPointCategory && category.iconName,
    )?.iconName
    group.hasPointFeatures = group.categories.some(
      (category) => category.hasPointFeatures,
    )
    group.hasNonPointFeatures = group.categories.some(
      (category) => category.hasNonPointFeatures,
    )
  })

  return Array.from(groupedByName.values())
})

function toggleItem(iconValue: string): void {
  modelValue.value = isSelected(iconValue)
    ? modelValue.value.filter((value) => value !== iconValue)
    : [...modelValue.value, iconValue]
}

function isSelected(iconValue: string): boolean {
  return modelValue.value.includes(iconValue)
}

function isGroupSelected(group: LegendItemGroup): boolean {
  return group.categories.some((category) => isSelected(category.value))
}

function toggleAll(group: LegendItemGroup): void {
  const itemValues = group.categories.map((item) => item.value)

  modelValue.value = isGroupSelected(group)
    ? modelValue.value.filter((value) => !itemValues.includes(value))
    : Array.from(new Set([...modelValue.value, ...itemValues]))
}
</script>

<style scoped>
.locations-legend__row {
  display: flex;
  align-items: center;
  gap: 2px;
  padding-inline-end: var(--ui-control-px);
}

/* A list row (src/components/ui/list/classes.ts) that toggles the group */
.locations-legend__group {
  display: flex;
  flex: 1 1 0;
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
  .locations-legend__group:hover {
    background-color: var(--ui-hover);
  }
}

.locations-legend__group:focus-visible {
  outline: var(--ui-ring-width) solid var(--ui-ring);
  outline-offset: calc(-1 * var(--ui-ring-width));
}

.locations-legend__group--deselected {
  color: var(--ui-disabled);
}

.locations-legend__title {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.locations-legend__categories {
  display: flex;
  align-items: center;
}

.locations-legend__category {
  padding-inline: 2px;
}

.location-icon {
  flex-shrink: 0;
  opacity: 0.3;
}

.location-icon-selected {
  opacity: 1;
}

.empty-threshold-icon {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.5;
  opacity: 0.5;
}
</style>
