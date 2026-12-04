<template>
  <v-container>
    <v-card title="Make a selection to download data" flat>
      <v-form v-model="selectionIsValid">
        <v-row class="ma-1">
          <v-col>
            <v-text-field
              v-model="smartQueryText"
              label="Smart query"
              placeholder="e.g. water level and discharge at Lobith, last 7 days"
              density="compact"
              variant="outlined"
              clearable
              prepend-icon="mdi-creation"
              :messages="smartQueryMessage"
              @keydown.enter.prevent="applySmartQuery"
              @click:clear="smartQueryMessage = ''"
            >
              <template v-slot:append>
                <v-btn
                  variant="tonal"
                  :disabled="!smartQueryText"
                  @click="applySmartQuery"
                >
                  Apply
                </v-btn>
              </template>
            </v-text-field>
          </v-col>
        </v-row>
        <v-row class="ma-1">
          <v-col v-for="(item, index) in attributes" :key="item.id">
            <v-autocomplete
              v-model="selectedAttributes[index]"
              :items="selectableAttributes[index]"
              :label="item.name"
              multiple
              density="compact"
              variant="outlined"
              clearable
              chips
              closable-chips
              prepend-icon="mdi-filter"
              @update:modelValue="updateLocations"
            />
          </v-col>
        </v-row>
        <v-row class="ma-1">
          <v-col>
            <v-autocomplete
              v-model="selectedParameterQualifiers"
              :items="parameterQualifiers"
              :item-title="(item) => getParameterQualifierName(item)"
              label="Parameters"
              multiple
              return-object
              density="compact"
              variant="outlined"
              clearable
              prepend-icon="mdi-scale"
              :rules="[rules.noEmptySelection]"
            >
              <template v-slot:selection="{ internalItem, index }">
                <span v-if="index < 4">{{ internalItem.title }}</span>
                <span v-else-if="index === 4"
                  >... ({{ selectedParameterQualifiers.length }} selected)</span
                >
              </template>
              <template v-slot:append-inner>
                <v-chip
                  >{{ selectedParameterQualifiers.length }} /
                  {{ parameterQualifiers.length }}</v-chip
                >
              </template>
            </v-autocomplete>
          </v-col>
        </v-row>
        <v-row class="ma-1">
          <v-col>
            <v-autocomplete
              v-model="selectedLocations"
              :items="locations"
              :item-title="(item) => getLocationName(item)"
              label="Locations"
              multiple
              return-object
              density="compact"
              variant="outlined"
              clearable
              prepend-icon="mdi-map-marker-multiple"
              :rules="[rules.noEmptySelection]"
            >
              <template v-slot:selection="{ internalItem, index }">
                <span v-if="index < 3">{{ internalItem.title }}</span>
                <span v-else-if="index === 3"
                  >... ({{ selectedLocations.length }} selected)</span
                >
              </template>
              <template v-slot:append-inner>
                <v-chip
                  >{{ selectedLocations.length }} /
                  {{ locations.length }}</v-chip
                >
              </template>
            </v-autocomplete>
          </v-col>
        </v-row>
        <v-row class="ma-1">
          <v-col>
            <v-text-field
              v-model="startDateString"
              label="Start date"
              density="compact"
              :rules="[
                rules.required,
                rules.date,
                rules.startDateBeforeEndDate,
              ]"
              variant="outlined"
              :key="endDateString"
            >
              <template v-slot:prepend>
                <v-menu offset-y :close-on-content-click="false">
                  <template v-slot:activator="{ props }">
                    <v-icon v-bind="props">mdi-calendar-start</v-icon>
                  </template>
                  <v-date-picker
                    v-model="startPickerDate"
                    no-title
                    hide-actions
                  >
                    <template #header></template>
                  </v-date-picker>
                </v-menu>
              </template>
            </v-text-field>
          </v-col>
          <v-col>
            <v-text-field
              v-model="endDateString"
              label="End date"
              density="compact"
              :rules="[rules.required, rules.date, rules.endDateAfterStartDate]"
              variant="outlined"
              :key="startDateString"
            >
              <template v-slot:prepend>
                <v-menu offset-y :close-on-content-click="false">
                  <template v-slot:activator="{ props }">
                    <v-icon v-bind="props">mdi-calendar-end</v-icon>
                  </template>
                  <v-date-picker v-model="endPickerDate" no-title hide-actions>
                    <template #header></template>
                  </v-date-picker>
                </v-menu>
              </template>
            </v-text-field>
          </v-col>
        </v-row>
      </v-form>
      <v-card-actions>
        <v-checkbox
          v-model="onlyDownloadMetaData"
          label="Only download meta-data"
          hide-details
          density="compact"
          class="mb-2"
        />
        <v-spacer />
        <v-btn
          variant="flat"
          prepend-icon="mdi-download"
          color="primary"
          @click="downloadData"
          :disabled="!selectionIsValid"
        >
          Download
        </v-btn>
      </v-card-actions>
    </v-card>
    <TimeSeriesFileDownloadComponent
      v-model="showDownloadDialog"
      :options="options"
      :startTime="downloadStartTime"
      :endTime="downloadEndTime"
      :filter="timeSeriesFilter"
    />
  </v-container>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted } from 'vue'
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
import { DateTime, type DateTimeMaybeValid } from 'luxon'
import { getDisplayTimeZone, toWallClockDate } from '@/lib/date/timeZone'
import { configManager } from '@/services/application-config'
import { createTransformRequestFn } from '@/lib/requests/transformRequest.ts'
import TimeSeriesFileDownloadComponent from '@/components/download/TimeSeriesFileDownloadComponent.vue'
import { useUserSettingsStore } from '@/stores/userSettings.ts'
import { ParameterQualifiersHeader } from '@/lib/download/types'
import { isEqual, uniqWith } from 'lodash-es'
import { filterToParams } from '@/lib/download/downloadFiles.ts'
import { DataDownloadFilter } from '@/lib/download/types/DataDownloadFilter.ts'
import { matchCandidates, parseSmartQuery } from '@/lib/download/smartQuery.ts'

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

const DATE_FMT = 'yyyy-MM-dd HH:mm'

const startDate = ref<Date>(getStartDateValue())
const startDateString = ref<string>(
  DateTime.fromJSDate(startDate.value).toFormat(DATE_FMT),
)

const endDate = ref<Date>(getEndDateValue())
const endDateString = ref<string>(
  DateTime.fromJSDate(endDate.value).toFormat(DATE_FMT),
)

const parameterQualifiersHeaders: ParameterQualifiersHeader[] = []

const rules = {
  noEmptySelection: (value: any[]) => {
    return (
      (value !== undefined && value.length > 0) || 'Select one or more items'
    )
  },
  required: (value: string) => (value !== undefined && !!value) || 'Required',
  date: (value: string) => {
    const date = DateTime.fromFormat(value || '', DATE_FMT)
    return !Number.isNaN(date.valueOf()) || 'Invalid date'
  },
  startDateBeforeEndDate: (value: string) => {
    const startDate = DateTime.fromFormat(value || '', DATE_FMT).toJSDate()
    return startDate < endDate.value || 'Start date should be before end date'
  },
  endDateAfterStartDate: (value: string) => {
    const endDate = DateTime.fromFormat(value || '', DATE_FMT).toJSDate()
    return endDate > startDate.value || 'End date should be after start date'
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

watch(startDateString, (newValue) => {
  let newDateTime: DateTimeMaybeValid = DateTime.fromFormat(newValue, DATE_FMT)
  if (!newDateTime.isValid) {
    return
  }
  startDate.value = newDateTime.toJSDate()
})

watch(endDateString, (newValue) => {
  let newDateTime: DateTimeMaybeValid = DateTime.fromFormat(newValue, DATE_FMT)
  if (!newDateTime.isValid) {
    return
  }
  endDate.value = newDateTime.toJSDate()
})

watch(startDate, (newValue) => {
  startDateString.value = DateTime.fromJSDate(newValue).toFormat(DATE_FMT)
})

watch(endDate, (newValue) => {
  endDateString.value = DateTime.fromJSDate(newValue).toFormat(DATE_FMT)
})

// Show the selected dates in the new display time zone on a change
watch(getDisplayTimeZone, () => {
  startDateString.value = DateTime.fromJSDate(startDate.value).toFormat(
    DATE_FMT,
  )
  endDateString.value = DateTime.fromJSDate(endDate.value).toFormat(DATE_FMT)
})

// The date pickers work in local time, so they get the date in the display
// time zone as local date. Picking a day keeps the time of day.
const startPickerDate = computed<Date>({
  get: () => toWallClockDate(startDate.value),
  set: (picked) => {
    startDate.value = withPickedDay(startDate.value, picked)
  },
})

const endPickerDate = computed<Date>({
  get: () => toWallClockDate(endDate.value),
  set: (picked) => {
    endDate.value = withPickedDay(endDate.value, picked)
  },
})

function withPickedDay(date: Date, picked: Date): Date {
  return DateTime.fromJSDate(date)
    .set({
      year: picked.getFullYear(),
      month: picked.getMonth() + 1,
      day: picked.getDate(),
    })
    .toJSDate()
}

const smartQueryText = ref('')
const smartQueryMessage = ref('')

// Fills only the fields the query mentions; other fields keep their value.
function applySmartQuery() {
  const result = parseSmartQuery(
    smartQueryText.value ?? '',
    parameterQualifiers.value.map((item) => ({
      item,
      terms: [
        getParameterName(allParameters.value, item, 'name'),
        getParameterName(allParameters.value, item, 'short name'),
        getParameterName(allParameters.value, item, 'id'),
      ].filter((term) => term !== ''),
    })),
    allLocations.value.map((item) => ({
      item,
      terms: [item.locationId, item.locationName, item.shortName]
        .filter((term): term is string => !!term)
        .flatMap((term) => [term, ...term.split(' - ')]),
    })),
  )

  const attributeValues = getAttributeValues(allLocations.value)
  const matchedAttributes = attributeValues.map((values) =>
    matchCandidates(
      smartQueryText.value ?? '',
      values.map((value) => ({ item: value, terms: [value] })),
    ),
  )

  const filled: string[] = []
  if (result.parameters.length > 0) {
    selectedParameterQualifiers.value = result.parameters
    filled.push('parameters')
  }
  if (result.locations.length > 0 || matchedAttributes.some((m) => m.length)) {
    selectedAttributes.value = matchedAttributes
    updateLocations()
    if (result.locations.length > 0) {
      const selectable = new Set(locations.value)
      const named = result.locations.filter((item) => selectable.has(item))
      if (named.length > 0) selectedLocations.value = named
    }
    attributes?.forEach((attribute, index) => {
      if (matchedAttributes[index].length > 0) filled.push(attribute.name)
    })
    if (result.locations.length > 0) filled.push('locations')
  }
  if (result.startDate && result.endDate) {
    startDate.value = result.startDate
    endDate.value = result.endDate
    filled.push('period')
  }
  smartQueryMessage.value =
    filled.length > 0
      ? `Filled: ${filled.join(', ')}`
      : 'Nothing recognised in the query'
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
  let startTimeRequest: DateTimeMaybeValid = DateTime.fromFormat(
    startDateString.value,
    DATE_FMT,
  )
  let endTimeRequest: DateTimeMaybeValid = DateTime.fromFormat(
    endDateString.value,
    DATE_FMT,
  )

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

  downloadStartTime.value = startTimeRequest.toJSDate()
  downloadEndTime.value = endTimeRequest.toJSDate()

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
