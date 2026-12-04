<template>
  <v-container fluid>
    <v-card flat>
      <v-alert
        v-if="loadErrors.length > 0"
        type="error"
        variant="tonal"
        class="ma-4"
      >
        <div v-for="error in loadErrors" :key="error">{{ error }}</div>
        <div>The data shown is incomplete and cannot be downloaded.</div>
        <template v-slot:append>
          <v-btn variant="text" @click="loadAll">Retry</v-btn>
        </template>
      </v-alert>
      <v-alert
        v-if="errors.length > 0"
        type="warning"
        variant="tonal"
        class="ma-4"
        closable
        @click:close="errors = []"
      >
        <div v-for="error in errors" :key="error">{{ error }}</div>
      </v-alert>
      <v-form v-model="selectionIsValid">
        <v-row class="ma-1">
          <v-col>
            <v-text-field
              v-model="smartQueryText"
              :class="{ 'smart-query--marked': querySegments.length > 0 }"
              label="Smart query"
              placeholder="e.g. water level and discharge at Lobith, last 7 days"
              density="compact"
              variant="outlined"
              clearable
              hide-details="auto"
              @keydown.enter.prevent="applySmartQuery"
              @click:clear="smartQueryMessage = ''"
            >
              <template v-slot:default>
                <div
                  v-if="querySegments.length > 0"
                  class="smart-query__marks"
                  aria-hidden="true"
                >
                  <template
                    v-for="(segment, index) in querySegments"
                    :key="index"
                  >
                    <span
                      v-if="segment.name"
                      :class="`mark--${segment.name}`"
                      class="mark"
                    >
                      {{ segment.text }}
                    </span>
                    <span v-else>{{ segment.text }}</span>
                  </template>
                </div>
              </template>
              <template v-slot:details>
                <div class="text-caption text-medium-emphasis">
                  <div
                    v-for="message in smartQueryMessages"
                    :key="message.startsWith('Indexing') ? 'indexing' : message"
                  >
                    {{ message }}
                  </div>
                </div>
              </template>
              <template v-slot:prepend>
                <v-icon
                  :icon="
                    smartMatching.state.value === 'loading'
                      ? 'mdi-loading mdi-spin'
                      : smartMatching.state.value === 'on'
                        ? 'mdi-creation'
                        : 'mdi-creation-outline'
                  "
                  :color="
                    smartMatching.state.value === 'on' ? 'primary' : undefined
                  "
                  title="Language model: also match by meaning (loads a local model)"
                  style="cursor: pointer"
                  @click="toggleSmartMatching"
                />
              </template>
              <template v-slot:append>
                <v-btn
                  variant="tonal"
                  :disabled="!smartQueryText"
                  :loading="smartQueryBusy"
                  @click="applySmartQuery"
                >
                  Apply
                </v-btn>
              </template>
            </v-text-field>
          </v-col>
          <v-col cols="auto">
            <v-btn
              variant="tonal"
              prepend-icon="mdi-basket-outline"
              :color="showBasket ? 'primary' : undefined"
              :aria-expanded="showBasket"
              @click="showBasket = !showBasket"
            >
              Basket ({{ basket.length }})
            </v-btn>
          </v-col>
        </v-row>
        <v-row v-if="changeTitle || !nothingSelected" class="ma-1">
          <v-col cols="12">
            <section
              class="changes-bar d-flex flex-wrap align-center px-3 py-2"
              aria-live="polite"
            >
              <template v-if="changeTitle">
                <div class="text-overline">
                  Selection changes
                  <span class="text-medium-emphasis text-none ml-1">
                    {{ changeTitle }}
                  </span>
                </div>
                <template v-if="changes.length > 0">
                  <span
                    v-for="item in changes"
                    :key="`${item.field}-${item.kind}-${item.to ?? item.from}`"
                    class="text-body-2"
                  >
                    <strong
                      class="mr-1"
                      :class="
                        item.kind === 'added' && !isSuggested(item.field)
                          ? 'text-success'
                          : item.kind === 'added'
                            ? 'suggested'
                            : item.kind === 'changed'
                              ? 'text-info'
                              : 'text-medium-emphasis'
                      "
                    >
                      {{
                        item.kind === 'added'
                          ? isSuggested(item.field)
                            ? '✦'
                            : '+'
                          : item.kind === 'cleared'
                            ? '−'
                            : '~'
                      }}
                    </strong>
                    <span
                      :class="`tone-text--${item.field}`"
                      class="text-caption mr-1"
                    >
                      {{ fieldNames[item.field] }}
                    </span>
                    <template v-if="item.kind === 'added'">{{
                      item.to
                    }}</template>
                    <s
                      v-else-if="item.kind === 'cleared'"
                      class="text-medium-emphasis"
                    >
                      {{ item.from }}
                    </s>
                    <template v-else>
                      <s class="text-medium-emphasis">{{ item.from }}</s>
                      → {{ item.to }}
                    </template>
                  </span>
                </template>
                <span v-else class="text-body-2 text-medium-emphasis">
                  The selection did not change.
                </span>
              </template>
              <v-spacer />
              <v-btn
                v-if="!nothingSelected"
                variant="text"
                size="small"
                prepend-icon="mdi-close"
                @click="clearSelection"
              >
                Reset selection
              </v-btn>
            </section>
          </v-col>
        </v-row>
        <v-row class="ma-1 content-row">
          <v-col cols="12" md="4" class="selection-panel d-flex flex-column">
            <section
              class="field-card field-card--what field-card--grow"
              :class="{
                'field-card--empty': selectedParameterQualifiers.length === 0,
              }"
            >
              <div class="d-flex align-center">
                <div class="text-overline">
                  WHAT
                  <span v-if="isSuggested('what')" class="suggested">✦</span>
                </div>
                <v-spacer />
                <v-chip size="x-small">
                  {{ selectedParameterQualifiers.length }} /
                  {{ parameterQualifiers.length }}
                </v-chip>
                <v-btn
                  v-if="selectedParameterQualifiers.length > 0"
                  size="x-small"
                  variant="text"
                  icon="mdi-close"
                  aria-label="Clear what"
                  @click="selectedParameterQualifiers = []"
                />
              </div>
              <v-list density="compact" class="option-list py-0">
                <v-list-item
                  v-for="item in parameterQualifiers"
                  :key="getParameterQualifierName(item)"
                  :title="getParameterQualifierName(item)"
                  :active="selectedParameterQualifiers.includes(item)"
                  color="primary"
                  @click="toggleParameter(item)"
                />
                <v-list-item
                  v-if="!loading && parameterQualifiers.length === 0"
                  class="text-medium-emphasis"
                  title="No parameters available"
                />
              </v-list>
            </section>
            <section
              class="field-card field-card--where field-card--grow"
              :class="{ 'field-card--empty': !hasAttributeSelection }"
            >
              <div class="d-flex align-center">
                <div class="text-overline">
                  WHERE
                  <span v-if="isSuggested('where')" class="suggested">✦</span>
                </div>
                <v-spacer />
                <v-btn
                  v-if="hasAttributeSelection"
                  size="x-small"
                  variant="text"
                  icon="mdi-close"
                  aria-label="Clear where"
                  @click="clearAttributes"
                />
              </div>
              <v-text-field
                v-model="whereSearch"
                :label="`Search ${attributes?.map((item) => item.name).join(', ')}`"
                density="compact"
                variant="outlined"
                clearable
                hide-details
                class="mb-1 flex-grow-0 flex-shrink-0"
              />
              <v-list density="compact" class="option-list py-0">
                <v-list-item
                  v-for="item in whereItems"
                  :key="`${item.index}|${item.value}`"
                  :title="item.value"
                  :active="selectedAttributes[item.index]?.includes(item.value)"
                  color="primary"
                  @click="toggleAttribute(item.index, item.value)"
                >
                  <template v-slot:append>
                    <span class="text-caption text-medium-emphasis">
                      {{ item.type }}
                    </span>
                  </template>
                </v-list-item>
                <v-list-item
                  v-if="!loading && whereItems.length === 0"
                  class="text-medium-emphasis"
                  title="No values available"
                />
              </v-list>
            </section>
            <section
              class="field-card field-card--when"
              :class="{ 'field-card--empty': !tokens.when }"
            >
              <div class="d-flex align-center">
                <div class="text-overline">WHEN</div>
                <v-spacer />
                <v-btn
                  v-if="startDateString || endDateString"
                  size="x-small"
                  variant="text"
                  icon="mdi-close"
                  aria-label="Clear period"
                  @click="clearPeriod"
                />
              </div>
              <v-text-field
                v-model="startDateString"
                label="Start date"
                density="compact"
                :rules="[rules.date, rules.startDateBeforeEndDate]"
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
              <v-text-field
                v-model="endDateString"
                label="End date"
                density="compact"
                :rules="[rules.date, rules.endDateAfterStartDate]"
                variant="outlined"
                :key="startDateString"
              >
                <template v-slot:prepend>
                  <v-menu offset-y :close-on-content-click="false">
                    <template v-slot:activator="{ props }">
                      <v-icon v-bind="props">mdi-calendar-end</v-icon>
                    </template>
                    <v-date-picker
                      v-model="endPickerDate"
                      no-title
                      hide-actions
                    >
                      <template #header></template>
                    </v-date-picker>
                  </v-menu>
                </template>
              </v-text-field>
            </section>
            <section
              class="field-card field-card--format"
              :class="{ 'field-card--empty': !tokens.format }"
            >
              <div class="d-flex align-center">
                <div class="text-overline">FORMAT</div>
                <v-spacer />
                <v-btn
                  v-if="selectedFormat"
                  size="x-small"
                  variant="text"
                  icon="mdi-close"
                  aria-label="Clear format"
                  @click="selectedFormat = undefined"
                />
              </div>
              <v-chip-group
                v-model="selectedFormat"
                selected-class="text-primary"
              >
                <v-chip
                  v-for="format in formatItems"
                  :key="format.value"
                  :value="format.value"
                  :disabled="format.disabled"
                  filter
                  variant="outlined"
                >
                  {{ format.title }}
                </v-chip>
              </v-chip-group>
            </section>
          </v-col>
          <v-col cols="12" :md="showBasket ? 5 : 8" class="d-flex flex-column">
            <section
              class="field-card field-card--grow"
              :class="{ 'field-card--empty': selectedLocations.length === 0 }"
            >
              <div class="d-flex align-center">
                <div class="text-overline">Locations</div>
                <v-spacer />
                <v-chip size="x-small">
                  {{ selectedLocations.length }} / {{ locations.length }}
                </v-chip>
                <v-btn
                  v-if="selectedLocations.length > 0"
                  size="x-small"
                  variant="text"
                  icon="mdi-close"
                  aria-label="Clear locations"
                  @click="selectedLocations = []"
                />
              </div>
              <v-text-field
                v-model="locationSearch"
                label="Search locations"
                density="compact"
                variant="outlined"
                clearable
                hide-details
                class="mb-1 flex-grow-0 flex-shrink-0"
              />
              <v-list density="compact" class="py-0">
                <v-list-item
                  :title="`Select all ${filteredLocations.length} shown location(s)`"
                  :active="allShownSelected"
                  :disabled="filteredLocations.length === 0"
                  color="primary"
                  @click="toggleShownLocations(!allShownSelected)"
                />
              </v-list>
              <v-progress-linear v-if="loading" indeterminate />
              <div
                v-else-if="filteredLocations.length === 0"
                class="text-caption text-medium-emphasis"
              >
                No locations found
              </div>
              <div v-else class="grow-body">
                <v-virtual-scroll
                  :items="filteredLocations"
                  height="100%"
                  item-height="40"
                >
                  <template v-slot:default="{ item }">
                    <v-list-item
                      density="compact"
                      :title="getLocationName(item)"
                      :active="selectedLocationIds.has(item.locationId)"
                      color="primary"
                      @click="toggleLocation(item)"
                    />
                  </template>
                </v-virtual-scroll>
              </div>
              <div
                v-if="hiddenSelectedCount > 0"
                class="text-caption text-medium-emphasis"
              >
                {{ hiddenSelectedCount }} selected location(s) are hidden by the
                search
              </div>
            </section>
            <v-card v-if="nothingSelected" variant="tonal" class="mt-3">
              <v-card-text>
                <div class="text-caption text-medium-emphasis">
                  <p class="mb-2">
                    <strong>Built-in rules · always on</strong><br />
                    Looks for known words: parameter and area names, dates and
                    month names (also with typos or in Dutch), formats such as
                    CSV. Fast and predictable, but only understands words it has
                    been given.
                  </p>
                  <p class="mb-2">
                    <strong>
                      Smart matching ·
                      {{ smartMatching.state.value === 'on' ? 'on' : 'off' }}
                    </strong>
                    <br />
                    Compares the meaning of your words with the catalogue, so
                    “the welsh hills” finds Severn Uplands and “after the new
                    year floods” finds Storm Henk. It only fills in what the
                    rules left open, marked ✦.
                  </p>
                  <p class="mb-0">
                    A small language model (MiniLM sentence embeddings, ~23 MB)
                    running in your browser. Nothing is sent to a server.
                  </p>
                </div>
              </v-card-text>
            </v-card>
            <div class="sticky-footer d-flex align-center mt-auto">
              <span
                v-if="!nothingSelected && selectionProblems.length > 0"
                class="text-caption text-warning"
              >
                Still required: {{ selectionProblems.join(', ') }}
              </span>
              <v-spacer />
              <v-btn
                variant="tonal"
                prepend-icon="mdi-basket-plus-outline"
                :disabled="!canDownload"
                @click="addToBasket"
              >
                Add to basket
              </v-btn>
            </div>
          </v-col>
          <v-col
            v-if="showBasket"
            cols="12"
            md="3"
            tag="aside"
            class="basket-panel d-flex flex-column"
            aria-label="Download basket"
          >
            <div class="d-flex align-center">
              <div class="text-subtitle-1 font-weight-bold">
                Download basket
              </div>
              <v-spacer />
              <v-btn
                size="x-small"
                variant="text"
                icon="mdi-close"
                aria-label="Close basket"
                @click="showBasket = false"
              />
            </div>
            <div class="mt-2">
              <div v-if="basket.length === 0" class="text-medium-emphasis">
                The basket is empty. Add selections to download them together.
              </div>
              <div v-else class="d-flex flex-column ga-2">
                <v-card
                  v-for="entry in basket"
                  :key="entry.id"
                  variant="outlined"
                  :title="entry.title"
                  :subtitle="entry.detail"
                >
                  <template v-slot:append>
                    <v-btn
                      size="x-small"
                      variant="text"
                      icon="mdi-close"
                      :aria-label="`Remove ${entry.title}`"
                      @click="removeFromBasket(entry.id)"
                    />
                  </template>
                  <v-card-text class="py-0 text-caption">
                    {{ entry.count }}
                  </v-card-text>
                  <v-card-text class="pb-0">
                    <v-text-field
                      v-model="entry.fileName"
                      label="File name"
                      :suffix="`.${effectiveFormat(entry)}`"
                      density="compact"
                      variant="underlined"
                      hide-details
                    />
                  </v-card-text>
                  <v-card-actions class="pt-0">
                    <v-checkbox
                      v-model="entry.filter.onlyHeaders"
                      label="Only download meta-data"
                      hide-details
                      density="compact"
                    />
                  </v-card-actions>
                </v-card>
              </div>
              <div v-if="basket.length > 0" class="text-caption mt-2">
                {{ basket.length }} data request(s) · estimated size
                unavailable. Dates are inclusive, {{ getDisplayTimeZone() }}.
              </div>
            </div>
            <div class="sticky-footer d-flex align-center mt-auto">
              <v-btn
                v-if="basket.length > 0"
                variant="text"
                @click="clearBasket"
                >Clear basket</v-btn
              >
              <v-spacer />
              <v-btn
                variant="flat"
                color="primary"
                prepend-icon="mdi-download"
                :disabled="basket.length === 0 || downloading"
                :loading="downloading"
                @click="downloadBasket"
              >
                Download
              </v-btn>
            </div>
          </v-col>
        </v-row>
      </v-form>
    </v-card>
  </v-container>
</template>

<script setup lang="ts">
import { ref, computed, watch, onMounted, nextTick } from 'vue'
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
import { getFilenameTimestamp } from '@/lib/date'
import { getDownloadFileUrl } from '@/lib/download/download'
import { useDownloadDisclaimerStore } from '@/stores/downloadDisclaimer'
import { useAlertsStore } from '@/stores/alerts'
import { getRequestHeaders } from '@/lib/requests/transformRequest'
import { getDisplayTimeZone, toWallClockDate } from '@/lib/date/timeZone'
import { configManager } from '@/services/application-config'
import { createTransformRequestFn } from '@/lib/requests/transformRequest.ts'
import { useUserSettingsStore } from '@/stores/userSettings.ts'
import { ParameterQualifiersHeader } from '@/lib/download/types'
import { isEqual, uniqWith } from 'lodash-es'
import {
  filterToParams,
  downloadFileAttachment,
} from '@/lib/download/downloadFiles.ts'
import { DataDownloadFilter } from '@/lib/download/types/DataDownloadFilter.ts'
import {
  findFormatSpans,
  findPeriodSpans,
  findPhraseSpans,
  findWordSpans,
  matchCandidates,
  matchCandidatesByWord,
  parseSmartQuery,
} from '@/lib/download/smartQuery.ts'
import type { TextSpan } from '@/lib/download/smartQuery.ts'
import {
  useSmartMatching,
  type SemanticEntry,
} from '@/composables/useSmartMatching.ts'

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

const selectionIsValid = ref(false)

interface BasketEntry {
  id: number
  title: string
  detail: string
  count: string
  fileName: string
  format: string
  filter: DataDownloadFilter
  startTime: Date
  endTime: Date
}
let basketCounter = 0
const basket = ref<BasketEntry[]>([])
const showBasket = ref(false)
const downloading = ref(false)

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
const errors = ref<string[]>([])

const selectedAttributes = ref<string[][]>([])

const DATE_FMT = 'yyyy-MM-dd HH:mm'

const startDate = ref<Date>(getStartDateValue())
const startDateString = ref<string>('')

const endDate = ref<Date>(getEndDateValue())
const endDateString = ref<string>('')

const parameterQualifiersHeaders: ParameterQualifiersHeader[] = []

// An unset period is reported in the review instead of in the fields.
const rules = {
  noEmptySelection: (value: any[]) => {
    return (
      (value !== undefined && value.length > 0) || 'Select one or more items'
    )
  },
  date: (value: string) => {
    if (!value) return true
    const date = DateTime.fromFormat(value, DATE_FMT)
    return !Number.isNaN(date.valueOf()) || 'Invalid date'
  },
  startDateBeforeEndDate: (value: string) => {
    if (!value || !endDateString.value) return true
    const startDate = DateTime.fromFormat(value, DATE_FMT).toJSDate()
    return startDate < endDate.value || 'Start date should be before end date'
  },
  endDateAfterStartDate: (value: string) => {
    if (!value || !startDateString.value) return true
    const endDate = DateTime.fromFormat(value, DATE_FMT).toJSDate()
    return endDate > startDate.value || 'End date should be after start date'
  },
}

const loading = ref(true)
const loadErrors = ref<string[]>([])
const locationSearch = ref('')
const selectedFormat = ref<string | undefined>(undefined)
const formatItems = computed(() => [
  { title: 'CSV', value: 'csv', disabled: false },
  { title: 'SSV', value: 'ssv', disabled: false },
  { title: 'JSON', value: 'json', disabled: false },
  { title: 'PI-XML', value: 'xml', disabled: false },
])

const hasAttributeSelection = computed(() =>
  selectedAttributes.value.some((values) => values?.length > 0),
)

function toggleAttribute(index: number, value: string) {
  const current = selectedAttributes.value[index] ?? []
  selectedAttributes.value[index] = current.includes(value)
    ? current.filter((item) => item !== value)
    : [...current, value]
  updateLocations()
}

const whereSearch = ref('')
// One list for all area attribute types (e.g. STATE and BASIN_NAME); each row
// shows its type and the search matches both value and type.
const whereItems = computed(() => {
  const search = (whereSearch.value ?? '').trim().toLowerCase()
  return (attributes ?? []).flatMap((attribute, index) =>
    (selectableAttributes.value[index] ?? [])
      .filter(
        (value) =>
          search === '' ||
          value.toLowerCase().includes(search) ||
          attribute.name.toLowerCase().includes(search),
      )
      .map((value) => ({ index, value, type: attribute.name })),
  )
})

function clearAttributes() {
  selectedAttributes.value = (attributes ?? []).map(() => [])
  updateLocations()
}

function toggleParameter(item: ParameterQualifiersHeader) {
  selectedParameterQualifiers.value =
    selectedParameterQualifiers.value.includes(item)
      ? selectedParameterQualifiers.value.filter((other) => other !== item)
      : [...selectedParameterQualifiers.value, item]
}

const selectedLocationIds = computed(
  () => new Set(selectedLocations.value.map((item) => item.locationId)),
)
const filteredLocations = computed(() => {
  const search = (locationSearch.value ?? '').trim().toLowerCase()
  if (search === '') return locations.value
  return locations.value.filter((item) =>
    [item.locationId, item.locationName, item.shortName].some((value) =>
      value?.toLowerCase().includes(search),
    ),
  )
})
const allShownSelected = computed(
  () =>
    filteredLocations.value.length > 0 &&
    filteredLocations.value.every((item) =>
      selectedLocationIds.value.has(item.locationId),
    ),
)
const someShownSelected = computed(() =>
  filteredLocations.value.some((item) =>
    selectedLocationIds.value.has(item.locationId),
  ),
)
const hiddenSelectedCount = computed(() => {
  const shown = new Set(filteredLocations.value.map((item) => item.locationId))
  return selectedLocations.value.filter((item) => !shown.has(item.locationId))
    .length
})
const nothingSelected = computed(
  () =>
    !loading.value &&
    selectedLocations.value.length === 0 &&
    selectedParameterQualifiers.value.length === 0 &&
    !hasAttributeSelection.value &&
    !startDateString.value &&
    !endDateString.value &&
    !selectedFormat.value,
)
const selectionProblems = computed(() => {
  if (loading.value) return []
  const problems: string[] = []
  if (selectedLocations.value.length === 0)
    problems.push('No locations selected')
  if (selectedParameterQualifiers.value.length === 0)
    problems.push('No parameters selected')
  if (!startDateString.value || !endDateString.value)
    problems.push('No period set')
  return problems
})
const canDownload = computed(
  () =>
    selectionIsValid.value &&
    !loading.value &&
    loadErrors.value.length === 0 &&
    selectionProblems.value.length === 0,
)

// Select all only touches the locations that are currently shown.
function toggleShownLocations(select: boolean | null) {
  const shownIds = new Set(
    filteredLocations.value.map((item) => item.locationId),
  )
  const kept = selectedLocations.value.filter(
    (item) => !shownIds.has(item.locationId),
  )
  selectedLocations.value = select
    ? [...kept, ...filteredLocations.value]
    : kept
}

function toggleLocation(location: Location) {
  selectedLocations.value = selectedLocationIds.value.has(location.locationId)
    ? selectedLocations.value.filter(
        (item) => item.locationId !== location.locationId,
      )
    : [...selectedLocations.value, location]
}

async function loadAll() {
  loading.value = true
  loadErrors.value = []
  parameterQualifiersHeaders.length = 0
  const tasks: [string, () => Promise<void>][] = [
    ['locations', loadLocations],
    ['parameters', loadParameters],
    ['time series headers', loadTimeSeriesHeaders],
  ]
  const results = await Promise.allSettled(tasks.map(([, load]) => load()))
  results.forEach((result, index) => {
    if (result.status === 'rejected')
      loadErrors.value.push(`Failed to load ${tasks[index][0]}`)
  })
  loading.value = false
}

onMounted(async () => {
  if (attributes) {
    selectedAttributes.value = attributes.map(() => [])
  }
  await loadAll()
  // The language model is enabled globally; index this node's data for it.
  if (smartMatching.enabled.value) await startSmartMatching()
})

async function loadLocations() {
  const locationsResponse = await getLocations()
  allLocations.value = locationsResponse
  locations.value = locationsResponse
  selectedLocations.value = []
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
  selectedParameterQualifiers.value = []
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
  if (startDateString.value)
    startDateString.value = DateTime.fromJSDate(startDate.value).toFormat(
      DATE_FMT,
    )
  if (endDateString.value)
    endDateString.value = DateTime.fromJSDate(endDate.value).toFormat(DATE_FMT)
})

// The date pickers work in local time, so they get the date in the display
// time zone as local date. Picking a day keeps the time of day.
const startPickerDate = computed<Date>({
  get: () => toWallClockDate(startDate.value),
  set: (picked) => {
    startDate.value = withPickedDay(startDate.value, picked)
    startDateString.value = DateTime.fromJSDate(startDate.value).toFormat(
      DATE_FMT,
    )
  },
})

const endPickerDate = computed<Date>({
  get: () => toWallClockDate(endDate.value),
  set: (picked) => {
    endDate.value = withPickedDay(endDate.value, picked)
    endDateString.value = DateTime.fromJSDate(endDate.value).toFormat(DATE_FMT)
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

type QueryMark = TextSpan & { name: FieldKey }
const queryMarks = ref<QueryMark[]>([])
const markedText = ref('')
// Splits the query into plain and coloured parts; only while the text is the
// one that was interpreted.
const querySegments = computed(() => {
  const text = smartQueryText.value ?? ''
  if (!text || text !== markedText.value || queryMarks.value.length === 0)
    return []
  const segments: { text: string; name?: FieldKey }[] = []
  let position = 0
  const sorted = [...queryMarks.value].sort((a, b) => a.index - b.index)
  for (const mark of sorted) {
    if (mark.index < position) continue
    if (mark.index > position)
      segments.push({ text: text.slice(position, mark.index) })
    segments.push({
      text: text.slice(mark.index, mark.index + mark.length),
      name: mark.name,
    })
    position = mark.index + mark.length
  }
  if (position < text.length) segments.push({ text: text.slice(position) })
  return segments
})
const smartQueryMessage = ref('')
const smartQueryBusy = ref(false)
const smartMatching = useSmartMatching()
const smartQueryMessages = computed(() =>
  [
    smartMatching.error.value,
    smartMatching.state.value === 'loading' ? smartMatching.status.value : '',
    smartQueryMessage.value,
  ].filter((message) => message !== ''),
)

function locationLabel(location: Location): string {
  return (location.locationName ?? location.locationId).split(' - ')[0]
}

async function toggleSmartMatching() {
  if (smartMatching.enabled.value) {
    smartMatching.stop()
    return
  }
  await startSmartMatching()
}

async function startSmartMatching() {
  const attributeValues = getAttributeValues(allLocations.value)
  const groups: Record<string, SemanticEntry[]> = {
    parameters: parameterQualifiers.value.map((item, index) => ({
      id: String(index),
      text: getParameterName(allParameters.value, item, 'name'),
    })),
    locations: allLocations.value.map((location) => ({
      id: location.locationId,
      text: locationLabel(location),
    })),
  }
  attributeValues.forEach((values, index) => {
    groups[`attribute:${index}`] = values.map((value) => ({
      id: value,
      text: value,
    }))
  })
  await smartMatching.start(groups)
}

type FieldKey = 'what' | 'where' | 'when' | 'format'
type Token = { value: string; label: string }
type Change = {
  field: FieldKey
  kind: 'added' | 'changed' | 'cleared'
  from?: string
  to?: string
}
const fieldKeys: FieldKey[] = ['what', 'where', 'when', 'format']
const fieldNames: Record<FieldKey, string> = {
  what: 'WHAT',
  where: 'WHERE',
  when: 'WHEN',
  format: 'FORMAT',
}

const tokens = computed(() => {
  const result: Partial<Record<FieldKey, Token>> = {}
  const parameters = selectedParameterQualifiers.value.map(
    getParameterQualifierName,
  )
  if (parameters.length > 0)
    result.what = {
      value: [...parameters].sort().join('|'),
      label: parameters.join(', '),
    }
  const areas = selectedAttributes.value.flat()
  if (areas.length > 0)
    result.where = {
      value: [...areas].sort().join('|'),
      label: areas.join(', '),
    }
  if (startDateString.value && endDateString.value)
    result.when = {
      value: `${startDateString.value}/${endDateString.value}`,
      label: `${startDateString.value} – ${endDateString.value}`,
    }
  if (selectedFormat.value)
    result.format = {
      value: selectedFormat.value,
      label: selectedFormat.value.toUpperCase(),
    }
  return result
})

function diffTokens(
  previous: Partial<Record<FieldKey, Token>>,
  next: Partial<Record<FieldKey, Token>>,
): Change[] {
  return fieldKeys.flatMap((field): Change[] => {
    const before = previous[field]
    const after = next[field]
    if (!before && after) return [{ field, kind: 'added', to: after.label }]
    if (before && !after)
      return [{ field, kind: 'cleared', from: before.label }]
    if (before && after && before.value !== after.value)
      return [{ field, kind: 'changed', from: before.label, to: after.label }]
    return []
  })
}

const changes = ref<Change[]>([])
const changeTitle = ref('')
// Fields filled in by smart matching, kept while the field holds that value.
const suggested = ref<Partial<Record<FieldKey, string>>>({})
let previousTokens = tokens.value
let interpreting = false

const isSuggested = (field: FieldKey) =>
  suggested.value[field] !== undefined &&
  suggested.value[field] === tokens.value[field]?.value

// Consecutive manual edits are shown as their net effect, so toggling a value
// on and off again leaves no change.
let manualBaseline = tokens.value

watch(tokens, (next) => {
  if (!interpreting && diffTokens(previousTokens, next).length > 0) {
    if (changeTitle.value !== 'Manual edit') manualBaseline = previousTokens
    changeTitle.value = 'Manual edit'
    changes.value = diffTokens(manualBaseline, next)
  }
  previousTokens = next
})

// Fills only the fields the query mentions; other fields keep their value.
// The language model, when on, only fills fields the rules left empty.
async function applySmartQuery() {
  if (smartQueryBusy.value) return
  smartQueryBusy.value = true
  const before = tokens.value
  interpreting = true
  let smartFilled = new Set<string>()
  try {
    smartFilled = await runSmartQuery()
  } finally {
    await nextTick()
    interpreting = false
    changeTitle.value = `Interpreted “${smartQueryText.value ?? ''}”`
    changes.value = diffTokens(before, tokens.value)
    previousTokens = tokens.value
    const filledByModel: Partial<Record<FieldKey, string>> = {}
    if (smartFilled.has('parameters'))
      filledByModel.what = tokens.value.what?.value
    if ((attributes ?? []).some((item) => smartFilled.has(item.name)))
      filledByModel.where = tokens.value.where?.value
    suggested.value = filledByModel
    smartQueryBusy.value = false
  }
}

async function runSmartQuery(): Promise<Set<string>> {
  const text = smartQueryText.value ?? ''
  const result = parseSmartQuery(
    text,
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
  const smartFilled = new Set<string>()
  const wordMatchedAttributes = new Set<number>()
  const matchedAttributes = attributeValues.map((values, index) => {
    const candidates = values.map((value) => ({ item: value, terms: [value] }))
    const exact = matchCandidates(text, candidates)
    if (exact.length > 0) return exact
    const byWord = matchCandidatesByWord(text, candidates)
    if (byWord.length > 0) {
      smartFilled.add(attributes?.[index]?.name ?? '')
      wordMatchedAttributes.add(index)
    }
    return byWord
  })
  if (result.parametersByWord && result.parameters.length > 0)
    smartFilled.add('parameters')

  // The words of the query behind each field, coloured in the input.
  const marks: QueryMark[] = []
  const addMarks = (name: FieldKey, spans: TextSpan[]) =>
    spans.forEach((span) => marks.push({ name, ...span }))
  const parameterTerms = result.parameters.flatMap((item) => [
    getParameterName(allParameters.value, item, 'name'),
    getParameterName(allParameters.value, item, 'short name'),
    getParameterName(allParameters.value, item, 'id'),
  ])
  addMarks(
    'what',
    result.parametersByWord
      ? findWordSpans(text, parameterTerms)
      : findPhraseSpans(text, parameterTerms),
  )
  matchedAttributes.forEach((matched, index) =>
    addMarks(
      'where',
      wordMatchedAttributes.has(index)
        ? findWordSpans(text, matched)
        : findPhraseSpans(text, matched),
    ),
  )
  addMarks(
    'where',
    findPhraseSpans(
      text,
      result.locations.flatMap((item) => [
        item.locationId,
        item.locationName ?? '',
      ]),
    ),
  )
  if (result.startDate && result.endDate)
    addMarks('when', findPeriodSpans(text))
  if (result.format) addMarks('format', findFormatSpans(text))
  queryMarks.value = marks
  markedText.value = text

  if (smartMatching.state.value === 'on') {
    const emptyGroups = [
      ...(result.parameters.length === 0 ? ['parameters'] : []),
      ...(result.locations.length === 0 ? ['locations'] : []),
      ...matchedAttributes.flatMap((matched, index) =>
        matched.length === 0 ? [`attribute:${index}`] : [],
      ),
    ]
    const semantic = await smartMatching.match(emptyGroups, text)
    const parameterIds = semantic['parameters'] ?? []
    if (parameterIds.length > 0) {
      result.parameters = parameterIds.map(
        (id) => parameterQualifiers.value[Number(id)],
      )
      smartFilled.add('parameters')
    }
    const locationIds = new Set(semantic['locations'] ?? [])
    if (locationIds.size > 0) {
      result.locations = allLocations.value.filter((location) =>
        locationIds.has(location.locationId),
      )
      smartFilled.add('locations')
    }
    matchedAttributes.forEach((matched, index) => {
      const values = semantic[`attribute:${index}`] ?? []
      if (values.length > 0) {
        matched.push(...values)
        smartFilled.add(attributes?.[index]?.name ?? '')
      }
    })
  }

  let smartQueryWarning = ''
  if (result.parameters.length > 0) {
    selectedParameterQualifiers.value = result.parameters
  }
  if (result.locations.length > 0 || matchedAttributes.some((m) => m.length)) {
    const requested = matchedAttributes.map((matched) => [...matched])
    selectedAttributes.value = matchedAttributes
    updateLocations()
    if (locations.value.length === 0) {
      // The recognised filters exclude each other; keep the full list instead.
      selectedAttributes.value = requested.map(() => [])
      updateLocations()
      smartQueryWarning = 'No locations match all recognised filters'
    } else {
      if (result.locations.length > 0) {
        const selectable = new Set(locations.value)
        const named = result.locations.filter((item) => selectable.has(item))
        if (named.length > 0) selectedLocations.value = named
      }
    }
  }
  if (result.startDate && result.endDate) {
    startDate.value = result.startDate
    endDate.value = result.endDate
    startDateString.value = DateTime.fromJSDate(result.startDate).toFormat(
      DATE_FMT,
    )
    endDateString.value = DateTime.fromJSDate(result.endDate).toFormat(DATE_FMT)
  }
  if (result.format) {
    selectedFormat.value = result.format
  }
  smartQueryMessage.value = smartQueryWarning
  return smartFilled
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

function buildRequest(): BasketEntry | undefined {
  const startTimeRequest: DateTimeMaybeValid = DateTime.fromFormat(
    startDateString.value,
    DATE_FMT,
  )
  const endTimeRequest: DateTimeMaybeValid = DateTime.fromFormat(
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

  const filter: DataDownloadFilter = {
    filterId: filterId,
    locationIds: joinUniqueStrings(selectedLocationIds),
    parameterIds: joinUniqueStrings(selectedParameterIds),
    qualifierIds: joinUniqueStrings(selectedQualifierIds),
    onlyHeaders: false,
  }
  const queryParameters = filterToParams(filter)
  if (queryParameters.length > 7500) {
    errors.value.push('Too many parameters or locations selected')
    return undefined
  }

  return {
    id: ++basketCounter,
    title: selectedParameterQualifiers.value
      .slice(0, 2)
      .map((item) => getParameterQualifierName(item))
      .join(', ')
      .concat(
        selectedParameterQualifiers.value.length > 2
          ? ` +${selectedParameterQualifiers.value.length - 2}`
          : '',
      ),
    detail: `${startDateString.value} – ${endDateString.value}`,
    count: `${selectedLocations.value.length} location(s), ${selectedParameterQualifiers.value.length} parameter(s)`,
    fileName: `timeseries_${getFilenameTimestamp()}_${basketCounter}`,
    format: selectedFormat.value ?? 'csv',
    filter,
    startTime: startTimeRequest.toJSDate(),
    endTime: endTimeRequest.toJSDate(),
  }
}

// The webservice cannot return csv or ssv for meta-data only requests.
function effectiveFormat(entry: BasketEntry): string {
  const tabular = entry.format === 'csv' || entry.format === 'ssv'
  return entry.filter.onlyHeaders && tabular ? 'json' : entry.format
}

function toDocumentFormat(format: string): DocumentFormat {
  switch (format) {
    case 'ssv':
      return DocumentFormat.PI_SSV_ID_AND_NAME
    case 'json':
      return DocumentFormat.PI_JSON
    case 'xml':
      return DocumentFormat.PI_XML
    default:
      return DocumentFormat.PI_CSV_ID_AND_NAME
  }
}

function toIsoUtc(date: Date): string | undefined {
  return (
    DateTime.fromJSDate(date, { zone: 'UTC' })
      .set({ millisecond: 0 })
      .toISO({ suppressMilliseconds: true }) ?? undefined
  )
}

async function downloadBasket() {
  const disclaimerStore = useDownloadDisclaimerStore()
  await disclaimerStore.ensureShown()
  if (disclaimerStore.isConfigured && !disclaimerStore.hasAccepted) return
  downloading.value = true
  try {
    const headers = await getRequestHeaders()
    for (const entry of basket.value) {
      const format = toDocumentFormat(effectiveFormat(entry))
      const url = getDownloadFileUrl(baseUrl, entry.filter, format, {
        startTime: toIsoUtc(entry.startTime),
        endTime: toIsoUtc(entry.endTime),
      })
      try {
        await downloadFileAttachment(
          url.href,
          entry.fileName.trim() || 'timeseries',
          format,
          headers,
        )
      } catch (error) {
        useAlertsStore().addAlert({
          type: 'error',
          message: error instanceof Error ? error.message : 'Download failed',
        })
      }
    }
  } finally {
    downloading.value = false
  }
}

function addToBasket() {
  const request = buildRequest()
  if (request) {
    basket.value.push(request)
    showBasket.value = true
  }
}

function removeFromBasket(id: number) {
  basket.value = basket.value.filter((entry) => entry.id !== id)
}

function clearBasket() {
  basket.value = []
}

function clearPeriod() {
  startDateString.value = ''
  endDateString.value = ''
}

function clearSelection() {
  selectedAttributes.value = (attributes ?? []).map(() => [])
  updateLocations()
  selectedLocations.value = []
  selectedParameterQualifiers.value = []
  startDateString.value = ''
  endDateString.value = ''
  selectedFormat.value = undefined
  locationSearch.value = ''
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

<style scoped>
.field-card {
  border: 1px solid rgb(var(--v-theme-on-surface), 0.2);
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
}

.field-card :deep(.v-btn--icon.v-btn--size-x-small) {
  width: 20px;
  height: 20px;
  margin-left: 4px;
  font-size: 10px;
}

.field-card--empty {
  border-style: dashed;
}

.field-card--what {
  --tone-rgb: 14, 165, 233;
}
.field-card--where {
  --tone-rgb: 16, 185, 129;
}
.field-card--when {
  --tone-rgb: 217, 70, 239;
}
.field-card--format {
  --tone-rgb: 129, 140, 248;
}

.field-card--what,
.field-card--where,
.field-card--when,
.field-card--format {
  border-color: rgba(var(--tone-rgb), 0.5);
  background: rgba(var(--tone-rgb), 0.08);
}

.field-card--what.field-card--empty,
.field-card--where.field-card--empty,
.field-card--when.field-card--empty,
.field-card--format.field-card--empty {
  border-color: rgba(var(--tone-rgb), 0.4);
  background: transparent;
}

.field-card--what > div > .text-overline,
.field-card--where > div > .text-overline,
.field-card--when > .text-overline,
.field-card--format > .text-overline {
  color: rgb(var(--tone-rgb));
}

.field-card--what :deep(.v-list-item--active),
.field-card--where :deep(.v-list-item--active) {
  color: inherit;
  background: rgba(var(--tone-rgb), 0.2);
  box-shadow: inset 0 0 0 1px rgba(var(--tone-rgb), 0.5);
}

.field-card--format :deep(.v-chip--selected) {
  color: inherit;
  background: rgba(var(--tone-rgb), 0.2);
  border-color: rgba(var(--tone-rgb), 0.6);
}

.suggested {
  color: rgb(167, 139, 250);
}

.tone-text--what {
  color: rgb(14, 165, 233);
}
.tone-text--where {
  color: rgb(16, 185, 129);
}
.tone-text--when {
  color: rgb(217, 70, 239);
}
.tone-text--format {
  color: rgb(129, 140, 248);
}

.smart-query--marked :deep(.v-field__input) {
  position: relative;
}

.smart-query--marked :deep(input) {
  color: transparent;
  caret-color: rgb(var(--v-theme-on-surface));
}

.smart-query__marks {
  position: absolute;
  inset: 0;
  padding: inherit;
  display: flex;
  align-items: center;
  white-space: pre;
  overflow: hidden;
  pointer-events: none;
}

.mark {
  border-radius: 3px;
}
.mark--what {
  background: rgba(14, 165, 233, 0.3);
}
.mark--where {
  background: rgba(16, 185, 129, 0.3);
}
.mark--when {
  background: rgba(217, 70, 239, 0.3);
}
.mark--format {
  background: rgba(129, 140, 248, 0.3);
}

.changes-bar {
  column-gap: 8px;
  row-gap: 4px;
  border: 1px solid rgba(167, 139, 250, 0.4);
  border-radius: 8px;
}

.option-list {
  flex: 1 1 0;
  min-height: 120px;
  overflow-y: auto;
}

.field-card--grow {
  display: flex;
  flex-direction: column;
  flex: 1 1 0;
  min-height: 200px;
}

.grow-body {
  flex: 1 1 0;
  min-height: 160px;
}

.selection-panel {
  border-right: 1px solid rgb(var(--v-theme-on-surface), 0.2);
}

.content-row {
  min-height: calc(100vh - 220px);
}

.basket-panel {
  border-left: 1px solid rgb(var(--v-theme-on-surface), 0.2);
  padding: 16px;
}

.sticky-footer {
  position: sticky;
  bottom: 0;
  z-index: 2;
  margin-top: 12px;
  padding: 12px 0;
  background: rgb(var(--v-theme-surface));
  border-top: 1px solid rgb(var(--v-theme-on-surface), 0.2);
}
</style>
