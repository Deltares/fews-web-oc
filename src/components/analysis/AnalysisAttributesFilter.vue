<template>
  <UiPopover
    :label="t('analysis.filterLocations')"
    max-width="36rem"
    v-if="Object.keys(locationAttributes).length > 0"
  >
    <template #activator="{ props }">
      <UiIconButton
        v-bind="props"
        icon="mdi-filter"
        :label="t('analysis.filterLocations')"
        variant="text"
        class="tw:ms-1"
      />
    </template>
    <div class="tw:max-h-96 tw:overflow-auto">
      <UiCardText>
        <div class="attributes-grid tw:gap-2">
          <div
            v-for="attribute in Object.values(locationAttributes)"
            :key="attribute.id"
          >
            <UiSelect
              v-model="selectedAttributes[attribute.id]"
              :items="
                Object.keys(attribute.valueToLocationIds ?? {}).map(
                  (value) => ({ value, label: value }),
                )
              "
              :label="attribute.name"
              :placeholder="t('analysis.selectValues')"
              multiple
              class="tw:w-60"
              clearable
            />
          </div>
        </div>
      </UiCardText>
    </div>
  </UiPopover>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiPopover from '@/components/ui/popover/UiPopover.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import {
  Location,
  LocationAttributeSelection1,
} from '@deltares/fews-pi-requests'
import { computed, ref, watch } from 'vue'

interface Props {
  locations: Location[]
  attributes?: LocationAttributeSelection1[]
}

const props = defineProps<Props>()
const { t } = useI18n()

const emit = defineEmits(['update:filteredLocationIds'])

const selectedAttributes = ref<Record<string, string[]>>({})

const filteredLocationIds = computed(() => {
  const locationIdsSet = new Set<string>()

  Object.entries(selectedAttributes.value).forEach(([attributeId, values]) => {
    const attribute = locationAttributes.value[attributeId]
    if (!attribute) return

    values.forEach((value) => {
      const locationIds = attribute.valueToLocationIds[value]
      if (locationIds) {
        locationIds.forEach((locationId) => {
          locationIdsSet.add(locationId)
        })
      }
    })
  })

  return Array.from(locationIdsSet)
})
watch(
  filteredLocationIds,
  (newLocationIds) => {
    emit('update:filteredLocationIds', newLocationIds)
  },
  { immediate: true },
)

type Attribute = {
  id: string
  name: string
  valueToLocationIds: Record<string, Set<string>>
}

const locationAttributes = computed(() => {
  const attributes: Record<string, Attribute> = {}

  props.locations.forEach((location) => {
    location.attributes?.forEach((attribute) => {
      if (!attribute.id || !attribute.value) return

      const configAttribute = props.attributes?.find(
        (a) => a.attributeId === attribute.id,
      )
      if (!configAttribute) return

      if (!attributes[attribute.id]) {
        attributes[attribute.id] = {
          id: attribute.id,
          name: configAttribute.name,
          valueToLocationIds: {},
        }
      }

      const attr = attributes[attribute.id]
      const valueSet = attr.valueToLocationIds[attribute.value] ?? new Set()
      valueSet.add(location.locationId)
      attr.valueToLocationIds[attribute.value] = valueSet
    })
  })

  return attributes
})
</script>

<style scoped>
.attributes-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
</style>
