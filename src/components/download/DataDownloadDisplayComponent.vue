<template>
  <div class="tw:mx-auto tw:max-w-5xl tw:p-4">
    <UiCard title="Make a selection to download data" variant="flat">
      <UiForm v-model="selectionIsValid" class="tw:grid tw:gap-3 tw:p-3">
        <div class="tw:flex tw:flex-wrap tw:gap-2">
          <UiAutocomplete
            v-for="(item, index) in attributes"
            :key="item.id"
            class="tw:flex-1"
            v-model="selectedAttributes[index]"
            :items="
              (selectableAttributes[index] ?? []).map((value) => ({
                value,
                label: value,
              }))
            "
            :label="item.name"
            multiple
            clearable
            prepend-icon="mdi-filter"
            @update:model-value="updateLocations"
          />
        </div>
        <UiSelect
          searchable
          v-model="parameterKeys"
          :items="parameterOptions"
          label="Parameters"
          :hint="
            parameterKeys.length + ' selected of ' + parameterOptions.length
          "
          multiple
          virtualized
          clearable
          prepend-icon="mdi-scale"
          :rules="[rules.noEmptySelection]"
        />
        <UiSelect
          searchable
          v-model="locationKeys"
          :items="locationOptions"
          label="Locations"
          :hint="locationKeys.length + ' selected of ' + locationOptions.length"
          multiple
          virtualized
          clearable
          prepend-icon="mdi-map-marker-multiple"
          :rules="[rules.noEmptySelection]"
        />
        <div class="tw:flex tw:flex-wrap tw:gap-3">
          <UiDateTimePicker
            class="tw:flex-1"
            v-model="startDate"
            label="Start date"
            required
            :errors="!startDate ? ['Required'] : []"
          />
          <UiDateTimePicker
            class="tw:flex-1"
            v-model="endDate"
            label="End date"
            required
            :errors="
              !endDate
                ? ['Required']
                : invalidRange
                  ? ['End date should be after start date']
                  : []
            "
          />
        </div>
      </UiForm>
      <UiCardActions>
        <UiCheckbox
          v-model="onlyDownloadMetaData"
          label="Only download meta-data"
        />
        <UiSpacer />
        <UiButton
          variant="filled"
          prepend-icon="mdi-download"
          @click="downloadData"
          :disabled="
            !selectionIsValid ||
            !startDate ||
            !endDate ||
            invalidRange ||
            !locationKeys.length ||
            !parameterKeys.length
          "
          >Download</UiButton
        >
      </UiCardActions>
    </UiCard>
    <TimeSeriesFileDownloadComponent
      v-model="showDownloadDialog"
      :options="options"
      :startTime="downloadStartTime"
      :endTime="downloadEndTime"
      :filter="timeSeriesFilter"
    />
  </div>
</template>
<script setup lang="ts">
import UiDateTimePicker from '@/components/ui/date-time/UiDateTimePicker.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiForm from '@/components/ui/field/UiForm.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiCardActions from '@/components/ui/card/UiCardActions.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiSelect from '@/components/ui/select/UiSelect.vue'
import UiAutocomplete from '@/components/ui/select/UiAutocomplete.vue'
import { ref, computed, onMounted } from 'vue'
import {
  DocumentFormat,
  Location,
  LocationsFilter,
  ParametersFilter,
  PiWebserviceProvider,
  TimeSeriesFilter,
  TimeSeriesParameter,
  TimeSeriesResult,
  TopologyActionFilter,
  TopologyNode,
} from '@deltares/fews-pi-requests'
import { DateTime } from 'luxon'
import { configManager } from '@/services/application-config'
import { createTransformRequestFn } from '@/lib/requests/transformRequest.ts'
import TimeSeriesFileDownloadComponent from '@/components/download/TimeSeriesFileDownloadComponent.vue'
import { useUserSettingsStore } from '@/stores/userSettings.ts'
import { ParameterQualifiersHeader } from '@/lib/download/types'
import { isEqual, uniqWith } from 'lodash-es'
import { filterToParams } from '@/lib/download/downloadFiles.ts'
import { DataDownloadFilter } from '@/lib/download/types/DataDownloadFilter.ts'

interface Props {
  nodeId?: string | string[]
  topologyNode: TopologyNode
}

const props = defineProps<Props>()
const settings = useUserSettingsStore()

const options = computed<
  Pick<TopologyActionFilter, 'useDisplayUnits' | 'convertDatum'>
>(() => {
  return {
    useDisplayUnits: settings.useDisplayUnits,
    convertDatum: settings.convertDatum,
  }
})

const showDownloadDialog = ref(false)
const selectionIsValid = ref(false)
const downloadStartTime = ref<Date>()
const downloadEndTime = ref<Date>()
const timeSeriesFilter = ref<DataDownloadFilter>()

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const piProvider = new PiWebserviceProvider(baseUrl, {
  transformRequestFn: createTransformRequestFn(),
})

const filterId = props.topologyNode.filterIds
  ? props.topologyNode.filterIds[0]
  : undefined
const attributes = props.topologyNode.dataDownloadDisplay?.attributes

const allLocations = ref<Location[]>([])
const locations = ref<Location[]>([])
const selectedLocations = ref<Location[]>([])

const allParameters = ref<TimeSeriesParameter[]>([])

const parameterQualifiers = ref<ParameterQualifiersHeader[]>([])
const selectedParameterQualifiers = ref<ParameterQualifiersHeader[]>([])
const selectableAttributes = ref<string[][]>([])
const onlyDownloadMetaData = ref(false)
const errors = ref<string[]>([])

const selectedAttributes = ref<string[][]>([])

const startDate = ref<Date | null>(getStartDateValue())
const endDate = ref<Date | null>(getEndDateValue())
const invalidRange = computed(
  () =>
    !!startDate.value && !!endDate.value && startDate.value >= endDate.value,
)
const parameterQualifiersHeaders: ParameterQualifiersHeader[] = []

function selection<T>(
  items: () => T[],
  selected: { value: T[] },
  label: (item: T) => string,
) {
  const options = computed(() =>
    items().map((item, i) => ({ label: label(item), value: String(i) })),
  )
  const keys = computed({
    get() {
      const chosen = new Set(selected.value)
      return options.value
        .filter(({ value }) => chosen.has(items()[Number(value)]))
        .map(({ value }) => value)
    },
    set(values: string[]) {
      selected.value = values.map((value) => items()[Number(value)])
    },
  })
  return { keys, options }
}
const { keys: parameterKeys, options: parameterOptions } = selection(
  () => parameterQualifiers.value,
  selectedParameterQualifiers,
  getParameterQualifierName,
)
const { keys: locationKeys, options: locationOptions } = selection(
  () => locations.value,
  selectedLocations,
  getLocationName,
)

const rules = {
  noEmptySelection: (value: string | string[] | null) => {
    return (
      (Array.isArray(value) && value.length > 0) || 'Select one or more items'
    )
  },
}

onMounted(async () => {
  if (attributes) {
    selectedAttributes.value = attributes.map(() => [])
  }
  await Promise.all([
    loadLocations(),
    loadParameters(),
    loadTimeSeriesHeaders(),
  ])
})

async function loadLocations() {
  const locationsResponse = await getLocations()
  allLocations.value = locationsResponse
  locations.value = locationsResponse
  selectedLocations.value = locationsResponse
  selectableAttributes.value = getAttributeValues(locationsResponse)
}

async function loadParameters() {
  allParameters.value = await getParameters()
}

async function loadTimeSeriesHeaders() {
  const headersResponse = await getTimeSeriesHeaders()
  headersResponse?.forEach((timeSeriesResult) => {
    const parameterQualifiersHeader: ParameterQualifiersHeader = {
      parameterId: timeSeriesResult.header?.parameterId,
      qualifiers: timeSeriesResult.header?.qualifierId,
    }
    parameterQualifiersHeaders.push(parameterQualifiersHeader)
  })
  parameterQualifiers.value = uniqWith(parameterQualifiersHeaders, isEqual)
  selectedParameterQualifiers.value = parameterQualifiers.value
}

function updateLocations() {
  const attributeIds =
    props.topologyNode.dataDownloadDisplay?.attributes.map((item) => item.id) ??
    []
  locations.value = getNewLocationList(
    allLocations.value,
    attributeIds,
    selectedAttributes.value,
  )
  selectedLocations.value = locations.value
  for (let index = 0; index < selectableAttributes.value.length; index++) {
    const selectedAttributesForOtherAttributes = selectedAttributes.value.map(
      (item, itemIndex) => (index == itemIndex ? [] : item),
    )
    const locationsFor = getNewLocationList(
      allLocations.value,
      attributeIds,
      selectedAttributesForOtherAttributes,
    )
    const newAttributeValues = getAttributeValues(locationsFor)
    selectableAttributes.value[index] = newAttributeValues[index]
  }
  for (let index = 0; index < selectableAttributes.value.length; index++) {
    selectedAttributes.value[index] = selectedAttributes.value[index].filter(
      (item) => selectableAttributes.value[index].includes(item),
    )
  }
}

// Luxon uses the display time zone by default, see setDisplayTimeZone
function getStartDateValue() {
  return DateTime.now().minus({ days: 14 }).startOf('day').toJSDate()
}

function getEndDateValue() {
  return DateTime.now().startOf('day').toJSDate()
}

function downloadData() {
  if (!startDate.value || !endDate.value || invalidRange.value) return
  const selectedParameterIds = selectedParameterQualifiers.value
    .map((parameterQualifier) => parameterQualifier.parameterId)
    .filter((parameterId) => parameterId !== undefined)

  const selectedQualifierIds = selectedParameterQualifiers.value
    .flatMap((parameterQualifier) => parameterQualifier.qualifiers)
    .filter((qualifier) => qualifier !== undefined)

  const selectedLocationIds = selectedLocations.value.map(
    (location) => location.locationId,
  )

  const joinUniqueStrings = (stringArray: string[]) =>
    stringArray.length > 0 ? uniqWith(stringArray).join(',') : undefined

  timeSeriesFilter.value = {
    filterId: filterId,
    locationIds: joinUniqueStrings(selectedLocationIds),
    parameterIds: joinUniqueStrings(selectedParameterIds),
    qualifierIds: joinUniqueStrings(selectedQualifierIds),
    onlyHeaders: onlyDownloadMetaData.value,
  }
  const queryParameters = filterToParams(timeSeriesFilter.value)
  if (queryParameters.length > 7500) {
    errors.value.push('Too many parameters or locations selected')
    return
  }

  downloadStartTime.value = startDate.value
  downloadEndTime.value = endDate.value

  showDownloadDialog.value = true
}

function getLocationName(location: Location): string {
  const showLocationName =
    props.topologyNode.dataDownloadDisplay?.showLocationName
  if (showLocationName === 'name')
    return location.locationName ?? location.locationId
  if (showLocationName === 'short name')
    return location.shortName ?? location.locationId
  return location.locationId
}

function getParameterName(
  parameters: TimeSeriesParameter[],
  parameterQualifiersHeader: ParameterQualifiersHeader,
  showParameterName?: 'name' | 'short name' | 'id',
) {
  const parameter = parameters.find(
    (item) => item.id === parameterQualifiersHeader.parameterId,
  )
  if (parameter === undefined) return ''
  if (showParameterName === 'name') return parameter.name ?? parameter.id
  if (showParameterName === 'short name')
    return parameter.shortName ?? parameter.id
  return parameter.id
}

function getParameterQualifierName(
  parameterQualifiersHeader: ParameterQualifiersHeader,
): string {
  const showParameterName =
    props.topologyNode.dataDownloadDisplay?.showParameterName
  const parameterName = getParameterName(
    allParameters.value,
    parameterQualifiersHeader,
    showParameterName,
  )
  if (parameterQualifiersHeader.qualifiers === undefined) return parameterName
  const qualifiers = ' (' + parameterQualifiersHeader.qualifiers.join(',') + ')'
  return parameterName + qualifiers
}

async function getTimeSeriesHeaders(): Promise<TimeSeriesResult[] | undefined> {
  const filter: TimeSeriesFilter = {
    onlyHeaders: true,
    filterId: filterId,
    documentFormat: DocumentFormat.PI_JSON,
  }
  const timeSeriesResponse = await piProvider.getTimeSeries(filter)
  return timeSeriesResponse.timeSeries
}

async function getLocations(): Promise<Location[]> {
  const filter: LocationsFilter = {
    showAttributes: true,
    showParentLocations: false,
    attributeIds: props.topologyNode.dataDownloadDisplay?.attributes.map(
      (item) => item.id,
    ),
    filterId: filterId,
    documentFormat: DocumentFormat.PI_JSON,
  }
  const locationsResponse = await piProvider.getLocations(filter)
  return locationsResponse.locations
}

function getAttributeValues(locations: Location[]): string[][] {
  const attributes = props.topologyNode.dataDownloadDisplay?.attributes
  if (!attributes) return []

  const attributeValuesMap: string[][] = attributes.map(() => [])

  locations.forEach((location) => {
    location.attributes?.forEach((attribute) => {
      const index = attributes.findIndex((attr) => attr.id === attribute.id)
      if (
        index !== -1 &&
        attribute.value &&
        !attributeValuesMap[index].includes(attribute.value)
      ) {
        attributeValuesMap[index].push(attribute.value)
      }
    })
  })

  attributeValuesMap.forEach((values) => {
    values.sort((left, right) => left.localeCompare(right))
  })
  return attributeValuesMap
}

async function getParameters(): Promise<TimeSeriesParameter[]> {
  if (props.topologyNode?.filterIds === undefined) return []
  const filter: ParametersFilter = {
    filterId: filterId,
    documentFormat: DocumentFormat.PI_JSON,
  }
  const parametersResponse = await piProvider.getParameters(filter)
  return parametersResponse.timeSeriesParameters
}

function getNewLocationList(
  allLocations: Location[],
  attributes: string[],
  selectedAttributes: string[][],
): Location[] {
  const newLocationList = []
  for (const location of allLocations) {
    if (isSelected(location, selectedAttributes, attributes)) {
      newLocationList.push(location)
    }
  }
  return newLocationList
}

function isSelected(
  location: Location,
  selectedValues: string[][],
  attributes: string[],
): boolean {
  for (let i = 0; i < attributes.length; i++) {
    const selectedValue: string[] = selectedValues[i]
    if (
      selectedValue === undefined ||
      selectedValue.length === 0 ||
      location.attributes === undefined
    )
      continue
    const foundAttribute = location.attributes?.find(
      (attribute) => attribute.id === attributes[i],
    )
    if (foundAttribute === undefined || foundAttribute.value === undefined)
      return false
    const attributeValue = foundAttribute.value
    if (
      selectedValue.filter((item) => attributeValue.includes(item)).length === 0
    )
      return false
  }
  return true
}
</script>
