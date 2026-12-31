<template>
  <div class="download-root tw:flex tw:flex-col tw:gap-3 tw:p-4">
    <UiAlert v-if="loadErrors.length > 0" type="error" variant="tonal">
      <div v-for="error in loadErrors" :key="error">
        {{ t(`download.loadFailed.${error}`) }}
      </div>
      <div>{{ t('download.dataIncomplete') }}</div>
      <template #actions>
        <UiButton @click="loadAll">{{ t('download.retry') }}</UiButton>
      </template>
    </UiAlert>
    <UiAlert
      v-if="errors.length > 0"
      type="warning"
      variant="tonal"
      closable
      @close="errors = []"
    >
      <div v-for="(error, index) in errors" :key="index">{{ t(error) }}</div>
    </UiAlert>

    <div class="tw:flex tw:items-start tw:gap-2">
      <UiIconButton
        class="tw:mt-6"
        :class="{
          'tw:text-(--ui-brand)': smartMatching.state.value === 'on',
          'spin-icon': smartMatching.state.value === 'loading',
        }"
        :icon="
          smartMatching.state.value === 'loading'
            ? 'mdi-loading'
            : smartMatching.state.value === 'on'
              ? 'mdi-creation'
              : 'mdi-creation-outline'
        "
        :label="t('download.smartQuery.modelToggle')"
        :aria-pressed="smartMatching.enabled.value"
        @click="toggleSmartMatching"
      />
      <UiField class="tw:flex-1" :label="t('download.smartQuery.label')">
        <div :class="fieldControlBoxClasses">
          <span class="tw:relative tw:flex tw:min-w-0 tw:flex-1">
            <span
              v-if="querySegments.length > 0"
              class="smart-query__marks"
              aria-hidden="true"
            >
              <template v-for="(segment, index) in querySegments" :key="index">
                <span
                  v-if="segment.name"
                  :class="`mark mark--${segment.name}`"
                  >{{ segment.text }}</span
                >
                <span v-else>{{ segment.text }}</span>
              </template>
            </span>
            <input
              v-model="smartQueryText"
              type="text"
              :aria-label="t('download.smartQuery.label')"
              :placeholder="t('download.smartQuery.placeholder')"
              :class="[
                fieldInputClasses,
                { 'smart-query--marked': querySegments.length > 0 },
              ]"
              @keydown.enter.prevent="applySmartQuery"
            />
          </span>
          <button
            v-if="smartQueryText"
            type="button"
            :aria-label="t('download.smartQuery.clear')"
            :class="fieldClearClasses"
            @click="clearSmartQuery"
          >
            <UiIcon name="mdi-close" size="sm" />
          </button>
        </div>
        <output class="tw:block tw:text-xs tw:text-(--ui-muted)">
          <span
            v-for="message in smartQueryMessages"
            :key="message.id"
            class="tw:block"
          >
            {{ message.text }}
          </span>
        </output>
      </UiField>
      <UiButton
        class="tw:mt-6"
        variant="tonal"
        :disabled="!smartQueryText"
        :loading="smartQueryBusy"
        @click="applySmartQuery"
      >
        {{ t('common.apply') }}
      </UiButton>
      <UiButton
        class="tw:mt-6"
        variant="tonal"
        prepend-icon="mdi-basket-outline"
        :active="showBasket"
        :aria-expanded="showBasket"
        @click="showBasket = !showBasket"
      >
        {{ t('download.basket.button', { count: basket.length }) }}
      </UiButton>
    </div>

    <section
      v-if="changeTitle || !nothingSelected"
      class="changes-bar tw:flex tw:flex-wrap tw:items-center tw:gap-x-2 tw:gap-y-1 tw:px-3 tw:py-2"
      aria-live="polite"
    >
      <template v-if="changeTitle">
        <div class="field-title">
          {{ t('download.selection.changes') }}
          <span class="tw:normal-case tw:text-(--ui-muted)">
            {{ changeTitle }}
          </span>
        </div>
        <template v-if="changes.length > 0">
          <span
            v-for="item in changes"
            :key="`${item.field}-${item.kind}-${item.to ?? item.from}`"
            class="tw:text-sm"
          >
            <strong
              class="tw:mr-1"
              :class="
                item.kind === 'added' && !isSuggested(item.field)
                  ? 'tw:text-(--ui-success)'
                  : item.kind === 'added'
                    ? 'suggested'
                    : item.kind === 'changed'
                      ? 'tw:text-(--ui-info)'
                      : 'tw:text-(--ui-muted)'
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
              class="tw:mr-1 tw:text-xs"
            >
              {{ t(`download.fields.${item.field}`) }}
            </span>
            <template v-if="item.kind === 'added'">{{ item.to }}</template>
            <s v-else-if="item.kind === 'cleared'" class="tw:text-(--ui-muted)">
              {{ item.from }}
            </s>
            <template v-else>
              <s class="tw:text-(--ui-muted)">{{ item.from }}</s>
              → {{ item.to }}
            </template>
          </span>
        </template>
        <span v-else class="tw:text-sm tw:text-(--ui-muted)">
          {{ t('download.selection.unchanged') }}
        </span>
      </template>
      <UiSpacer />
      <UiButton
        v-if="!nothingSelected"
        size="sm"
        prepend-icon="mdi-close"
        @click="clearSelection"
      >
        {{ t('download.selection.reset') }}
      </UiButton>
    </section>

    <div class="content-row" :class="{ 'content-row--basket': showBasket }">
      <div class="selection-panel tw:flex tw:flex-col">
        <section
          class="field-card field-card--what field-card--grow"
          :class="{
            'field-card--empty': selectedParameterQualifiers.length === 0,
          }"
        >
          <div class="tw:flex tw:items-center tw:gap-1">
            <div class="field-title">
              {{ t('download.fields.what') }}
              <span v-if="isSuggested('what')" class="suggested">✦</span>
            </div>
            <UiSpacer />
            <UiChip>
              {{ selectedParameterQualifiers.length }} /
              {{ parameterQualifiers.length }}
            </UiChip>
            <UiIconButton
              v-if="selectedParameterQualifiers.length > 0"
              size="sm"
              icon="mdi-close"
              :label="t('download.clearWhat')"
              @click="selectedParameterQualifiers = []"
            />
          </div>
          <div class="option-list">
            <UiList>
              <UiListItem
                v-for="item in parameterQualifiers"
                :key="getParameterQualifierName(item)"
                :title="getParameterQualifierName(item)"
                :active="selectedParameterQualifiers.includes(item)"
                @click="toggleParameter(item)"
              />
              <UiListItem
                v-if="!loading && parameterQualifiers.length === 0"
                class="tw:text-(--ui-muted)"
                :title="t('download.noParameters')"
              />
            </UiList>
          </div>
        </section>
        <section
          class="field-card field-card--where field-card--grow"
          :class="{ 'field-card--empty': !hasAttributeSelection }"
        >
          <div class="tw:flex tw:items-center tw:gap-1">
            <div class="field-title">
              {{ t('download.fields.where') }}
              <span v-if="isSuggested('where')" class="suggested">✦</span>
            </div>
            <UiSpacer />
            <UiIconButton
              v-if="hasAttributeSelection"
              size="sm"
              icon="mdi-close"
              :label="t('download.clearWhere')"
              @click="clearAttributes"
            />
          </div>
          <UiTextField
            v-model="whereSearch"
            :aria-label="searchAttributesLabel"
            :placeholder="searchAttributesLabel"
            clearable
          />
          <div class="option-list">
            <UiList>
              <UiListItem
                v-for="item in whereItems"
                :key="`${item.index}|${item.value}`"
                :title="item.value"
                :active="selectedAttributes[item.index]?.includes(item.value)"
                @click="toggleAttribute(item.index, item.value)"
              >
                <template #append>
                  <span class="tw:text-xs tw:text-(--ui-muted)">
                    {{ item.type }}
                  </span>
                </template>
              </UiListItem>
              <UiListItem
                v-if="!loading && whereItems.length === 0"
                class="tw:text-(--ui-muted)"
                :title="t('download.noValues')"
              />
            </UiList>
          </div>
        </section>
        <section
          class="field-card field-card--when"
          :class="{ 'field-card--empty': !tokens.when }"
        >
          <div class="tw:flex tw:items-center tw:gap-1">
            <div class="field-title">{{ t('download.fields.when') }}</div>
            <UiSpacer />
            <UiIconButton
              v-if="startDate || endDate"
              size="sm"
              icon="mdi-close"
              :label="t('download.clearPeriod')"
              @click="clearPeriod"
            />
          </div>
          <UiDateTimePicker
            v-model="startDate"
            :label="t('common.startDate')"
          />
          <UiDateTimePicker
            v-model="endDate"
            :label="t('common.endDate')"
            :errors="periodErrors"
          />
        </section>
        <section
          class="field-card field-card--format"
          :class="{ 'field-card--empty': !tokens.format }"
        >
          <div class="tw:flex tw:items-center tw:gap-1">
            <div class="field-title">{{ t('download.fields.format') }}</div>
            <UiSpacer />
            <UiIconButton
              v-if="selectedFormat"
              size="sm"
              icon="mdi-close"
              :label="t('download.clearFormat')"
              @click="selectedFormat = undefined"
            />
          </div>
          <UiChipGroup
            v-model="formatChip"
            column
            :aria-label="t('download.format')"
          >
            <UiChip
              v-for="format in formatItems"
              :key="format.value"
              :value="format.value"
              variant="outlined"
            >
              {{ format.title }}
            </UiChip>
          </UiChipGroup>
        </section>
      </div>

      <div class="tw:flex tw:min-w-0 tw:flex-col">
        <section
          class="field-card field-card--grow"
          :class="{ 'field-card--empty': selectedLocations.length === 0 }"
        >
          <div class="tw:flex tw:items-center tw:gap-1">
            <div class="field-title">{{ t('download.locations') }}</div>
            <UiSpacer />
            <UiChip>
              {{ selectedLocations.length }} / {{ locations.length }}
            </UiChip>
            <UiIconButton
              v-if="selectedLocations.length > 0"
              size="sm"
              icon="mdi-close"
              :label="t('download.clearLocations')"
              @click="selectedLocations = []"
            />
          </div>
          <UiTextField
            v-model="locationSearch"
            :aria-label="t('search.searchLocation')"
            :placeholder="t('search.searchLocation')"
            clearable
          />
          <UiList>
            <UiListItem
              :title="
                t(
                  'download.selectShown',
                  { count: filteredLocations.length },
                  filteredLocations.length,
                )
              "
              :active="allShownSelected"
              :disabled="filteredLocations.length === 0"
              @click="toggleShownLocations(!allShownSelected)"
            />
          </UiList>
          <UiProgressLinear v-if="loading" indeterminate />
          <div
            v-else-if="filteredLocations.length === 0"
            class="tw:text-xs tw:text-(--ui-muted)"
          >
            {{ t('download.noLocationsFound') }}
          </div>
          <div v-else class="grow-body">
            <UiVirtualList
              :items="filteredLocations"
              item-key="locationId"
              height="100%"
              :aria-label="t('download.locations')"
            >
              <template #default="{ item }">
                <UiListItem
                  :title="getLocationName(item)"
                  :active="selectedLocationIds.has(item.locationId)"
                  @click="toggleLocation(item)"
                />
              </template>
            </UiVirtualList>
          </div>
          <div
            v-if="hiddenSelectedCount > 0"
            class="tw:text-xs tw:text-(--ui-muted)"
          >
            {{ t('download.hiddenSelected', { count: hiddenSelectedCount }) }}
          </div>
        </section>
        <UiCard v-if="nothingSelected" variant="tonal" class="tw:mt-3">
          <UiCardText>
            <div class="tw:text-xs tw:text-(--ui-muted)">
              <p class="tw:mt-0 tw:mb-2">
                <strong>{{ t('download.smartQuery.rulesTitle') }}</strong><br />
                {{ t('download.smartQuery.rules') }}
              </p>
              <p class="tw:mt-0 tw:mb-2">
                <strong>
                  {{
                    t('download.smartQuery.matchingTitle', {
                      state: t(
                        smartMatching.state.value === 'on'
                          ? 'download.smartQuery.on'
                          : 'download.smartQuery.off',
                      ),
                    })
                  }}
                </strong>
                <br />
                {{ t('download.smartQuery.matching') }}
              </p>
              <p class="tw:m-0">{{ t('download.smartQuery.model') }}</p>
            </div>
          </UiCardText>
        </UiCard>
        <div class="sticky-footer tw:mt-auto tw:flex tw:items-center tw:gap-2">
          <span
            v-if="!nothingSelected && selectionProblems.length > 0"
            class="tw:text-xs tw:text-(--ui-warning-text)"
          >
            {{
              t('download.selection.stillRequired', {
                items: selectionProblems.map((key) => t(key)).join(', '),
              })
            }}
          </span>
          <UiSpacer />
          <UiButton
            variant="tonal"
            prepend-icon="mdi-basket-plus-outline"
            :disabled="!canDownload"
            @click="addToBasket"
          >
            {{ t('download.basket.add') }}
          </UiButton>
        </div>
      </div>

      <aside
        v-if="showBasket"
        class="basket-panel tw:flex tw:min-w-0 tw:flex-col"
        :aria-label="t('download.basket.title')"
      >
        <div class="tw:flex tw:items-center">
          <div class="tw:font-bold">{{ t('download.basket.title') }}</div>
          <UiSpacer />
          <UiIconButton
            size="sm"
            icon="mdi-close"
            :label="t('download.basket.close')"
            @click="showBasket = false"
          />
        </div>
        <div class="tw:mt-2 tw:flex-1">
          <div v-if="basket.length === 0" class="tw:text-(--ui-muted)">
            {{ t('download.basket.empty') }}
          </div>
          <div v-else class="tw:flex tw:flex-col tw:gap-2">
            <UiCard
              v-for="entry in basket"
              :key="entry.id"
              variant="outlined"
              :title="entry.title"
              :subtitle="periodText(entry.startTime, entry.endTime)"
            >
              <template #append>
                <UiIconButton
                  size="sm"
                  icon="mdi-close"
                  :label="t('common.removeItem', { item: entry.title })"
                  @click="removeFromBasket(entry.id)"
                />
              </template>
              <UiCardText class="tw:flex tw:flex-col tw:gap-2">
                <div class="tw:text-xs">
                  {{
                    t('download.basket.entry', {
                      locations: entry.locationCount,
                      parameters: entry.parameterCount,
                    })
                  }}
                </div>
                <UiTextField
                  v-model="entry.fileName"
                  :label="t('download.basket.fileName')"
                >
                  <template #suffix>
                    <span class="tw:text-(--ui-muted)">
                      .{{ effectiveFormat(entry) }}
                    </span>
                  </template>
                </UiTextField>
              </UiCardText>
              <UiCardActions>
                <UiCheckbox
                  v-model="entry.filter.onlyHeaders"
                  :label="t('download.basket.headersOnly')"
                />
              </UiCardActions>
            </UiCard>
          </div>
          <div v-if="basket.length > 0" class="tw:mt-2 tw:text-xs">
            {{
              t('download.basket.summary', {
                count: basket.length,
                zone: getDisplayTimeZone(),
              })
            }}
          </div>
        </div>
        <div class="sticky-footer tw:mt-auto tw:flex tw:items-center">
          <UiButton v-if="basket.length > 0" @click="clearBasket">
            {{ t('download.basket.clear') }}
          </UiButton>
          <UiSpacer />
          <UiButton
            variant="filled"
            prepend-icon="mdi-download"
            :disabled="basket.length === 0"
            :loading="downloading"
            @click="downloadBasket"
          >
            {{ t('download.download') }}
          </UiButton>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import UiAlert from '@/components/ui/alert/UiAlert.vue'
import UiButton from '@/components/ui/button/UiButton.vue'
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiCard from '@/components/ui/card/UiCard.vue'
import UiCardActions from '@/components/ui/card/UiCardActions.vue'
import UiCardText from '@/components/ui/card/UiCardText.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiChipGroup from '@/components/ui/chip/UiChipGroup.vue'
import UiDateTimePicker from '@/components/ui/date-time/UiDateTimePicker.vue'
import UiCheckbox from '@/components/ui/field/UiCheckbox.vue'
import UiField from '@/components/ui/field/UiField.vue'
import UiTextField from '@/components/ui/field/UiTextField.vue'
import {
  fieldClearClasses,
  fieldControlBoxClasses,
  fieldInputClasses,
} from '@/components/ui/field/classes'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'
import UiList from '@/components/ui/list/UiList.vue'
import UiListItem from '@/components/ui/list/UiListItem.vue'
import UiProgressLinear from '@/components/ui/progress/UiProgressLinear.vue'
import UiVirtualList from '@/components/ui/virtual/UiVirtualList.vue'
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
  TopologyNode,
} from '@deltares/fews-pi-requests'
import { DateTime } from 'luxon'
import { getFilenameTimestamp } from '@/lib/date'
import { getDownloadFileUrl } from '@/lib/download/download'
import { useDownloadDisclaimerStore } from '@/stores/downloadDisclaimer'
import { useAlertsStore } from '@/stores/alerts'
import { getRequestHeaders } from '@/lib/requests/transformRequest'
import { getDisplayTimeZone } from '@/lib/date/timeZone'
import { configManager } from '@/services/application-config'
import { createTransformRequestFn } from '@/lib/requests/transformRequest.ts'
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
const { t } = useI18n()

interface BasketEntry {
  id: number
  title: string
  locationCount: number
  parameterCount: number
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
/** Message keys, so they follow the language */
const errors = ref<string[]>([])

const selectedAttributes = ref<string[][]>([])

const DATE_FMT = 'yyyy-MM-dd HH:mm'

const startDate = ref<Date | null>(null)
const endDate = ref<Date | null>(null)

// Reading the display time zone updates the text when it changes.
function formatDate(date: Date | null): string {
  if (!date) return ''
  getDisplayTimeZone()
  return DateTime.fromJSDate(date).toFormat(DATE_FMT)
}
const startDateString = computed(() => formatDate(startDate.value))
const endDateString = computed(() => formatDate(endDate.value))
function periodText(start: Date | null, end: Date | null): string {
  return `${formatDisplayDate(start, 'dateTime')} – ${formatDisplayDate(end, 'dateTime')}`
}
const periodLabel = computed(() => periodText(startDate.value, endDate.value))

const periodErrors = computed(() =>
  startDate.value && endDate.value && startDate.value >= endDate.value
    ? [t('download.periodOrder')]
    : [],
)

const parameterQualifiersHeaders: ParameterQualifiersHeader[] = []

const loading = ref(true)
/** The parts that failed to load, as keys of download.loadFailed */
const loadErrors = ref<string[]>([])
const locationSearch = ref('')
const selectedFormat = ref<string | undefined>(undefined)
const formatItems = [
  { title: 'CSV', value: 'csv' },
  { title: 'SSV', value: 'ssv' },
  { title: 'JSON', value: 'json' },
  { title: 'PI-XML', value: 'xml' },
]
// The chip group reports no selection as null.
const formatChip = computed({
  get: () => selectedFormat.value ?? null,
  set: (value) => {
    selectedFormat.value = typeof value === 'string' ? value : undefined
  },
})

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
    !startDate.value &&
    !endDate.value &&
    !selectedFormat.value,
)
const selectionProblems = computed(() => {
  if (loading.value) return []
  const problems: string[] = []
  if (selectedLocations.value.length === 0)
    problems.push('search.noSelectedLocation')
  if (selectedParameterQualifiers.value.length === 0)
    problems.push('download.noParametersSelected')
  if (!startDate.value || !endDate.value) problems.push('download.noPeriod')
  return problems
})
const canDownload = computed(
  () =>
    periodErrors.value.length === 0 &&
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
    ['headers', loadTimeSeriesHeaders],
  ]
  const results = await Promise.allSettled(tasks.map(([, load]) => load()))
  results.forEach((result, index) => {
    if (result.status === 'rejected') loadErrors.value.push(tasks[index][0])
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

const smartQueryText = ref('')

function clearSmartQuery() {
  smartQueryText.value = ''
  smartQueryWarning.value = undefined
}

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
/** The message key of what the query could not do */
const smartQueryWarning = ref<string>()
const smartQueryBusy = ref(false)
const smartMatching = useSmartMatching()
const smartQueryMessages = computed(() =>
  [
    { id: 'error', text: smartMatching.error.value },
    {
      id: 'status',
      text:
        smartMatching.state.value === 'loading'
          ? smartMatching.status.value
          : '',
    },
    {
      id: 'warning',
      text: smartQueryWarning.value ? t(smartQueryWarning.value) : '',
    },
  ].filter((message) => message.text !== ''),
)
const searchAttributesLabel = computed(() =>
  t('download.searchAttributes', {
    names: attributes?.map((item) => item.name).join(', ') ?? '',
  }),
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
const compareText = (a: string, b: string) => a.localeCompare(b)

const tokens = computed(() => {
  const result: Partial<Record<FieldKey, Token>> = {}
  const parameters = selectedParameterQualifiers.value.map(
    getParameterQualifierName,
  )
  if (parameters.length > 0)
    result.what = {
      value: parameters.toSorted(compareText).join('|'),
      label: parameters.join(', '),
    }
  const areas = selectedAttributes.value.flat()
  if (areas.length > 0)
    result.where = {
      value: areas.toSorted(compareText).join('|'),
      label: areas.join(', '),
    }
  if (startDateString.value && endDateString.value)
    result.when = {
      value: `${startDateString.value}/${endDateString.value}`,
      label: periodLabel.value,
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
/** Where the changes come from; the query as it was applied */
const changeSource = ref<{ manual: true } | { query: string }>()
const changeTitle = computed(() => {
  const source = changeSource.value
  if (!source) return ''
  return 'manual' in source
    ? t('download.selection.manualEdit')
    : t('download.selection.interpreted', { query: source.query })
})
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
    if (!changeSource.value || !('manual' in changeSource.value))
      manualBaseline = previousTokens
    changeSource.value = { manual: true }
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
    changeSource.value = { query: smartQueryText.value ?? '' }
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

type ParsedQuery = ReturnType<
  typeof parseSmartQuery<
    (typeof parameterQualifiers.value)[number],
    (typeof allLocations.value)[number]
  >
>

function getParameterTerms(
  item: (typeof parameterQualifiers.value)[number],
): string[] {
  return [
    getParameterName(allParameters.value, item, 'name'),
    getParameterName(allParameters.value, item, 'short name'),
    getParameterName(allParameters.value, item, 'id'),
  ]
}

function parseQuery(text: string): ParsedQuery {
  return parseSmartQuery(
    text,
    parameterQualifiers.value.map((item) => ({
      item,
      terms: getParameterTerms(item).filter((term) => term !== ''),
    })),
    allLocations.value.map((item) => ({
      item,
      terms: [item.locationId, item.locationName, item.shortName]
        .filter((term): term is string => !!term)
        .flatMap((term) => [term, ...term.split(' - ')]),
    })),
  )
}

// Matches the query against the values of every attribute, exactly when
// possible and by word otherwise.
function matchAttributes(text: string) {
  const byWordIndices = new Set<number>()
  const matched = getAttributeValues(allLocations.value).map(
    (values, index) => {
      const candidates = values.map((value) => ({
        item: value,
        terms: [value],
      }))
      const exact = matchCandidates(text, candidates)
      if (exact.length > 0) return exact
      const byWord = matchCandidatesByWord(text, candidates)
      if (byWord.length > 0) byWordIndices.add(index)
      return byWord
    },
  )
  return { matched, byWordIndices }
}

type AttributeMatches = ReturnType<typeof matchAttributes>

// The words of the query behind each field, coloured in the input.
function findQueryMarks(
  text: string,
  result: ParsedQuery,
  attributeMatches: AttributeMatches,
): QueryMark[] {
  const marks: QueryMark[] = []
  const addMarks = (name: FieldKey, spans: TextSpan[]) =>
    spans.forEach((span) => marks.push({ name, ...span }))
  const parameterTerms = result.parameters.flatMap(getParameterTerms)
  addMarks(
    'what',
    result.parametersByWord
      ? findWordSpans(text, parameterTerms)
      : findPhraseSpans(text, parameterTerms),
  )
  attributeMatches.matched.forEach((matched, index) =>
    addMarks(
      'where',
      attributeMatches.byWordIndices.has(index)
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
  return marks
}

// Lets the language model fill the groups the rules left empty, and records
// which ones it filled in smartFilled.
async function addSemanticMatches(
  text: string,
  result: ParsedQuery,
  matchedAttributes: AttributeMatches['matched'],
  smartFilled: Set<string>,
) {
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

// Selects the recognised filters and locations, and returns a warning when
// they cannot be applied.
function applyLocationMatches(
  result: ParsedQuery,
  matchedAttributes: AttributeMatches['matched'],
): string {
  const hasAttributes = matchedAttributes.some((m) => m.length)
  if (result.locations.length === 0 && !hasAttributes) return ''

  const requested = matchedAttributes.map((matched) => [...matched])
  selectedAttributes.value = matchedAttributes
  updateLocations()
  if (locations.value.length === 0) {
    // The recognised filters exclude each other; keep the full list instead.
    selectedAttributes.value = requested.map(() => [])
    updateLocations()
    return 'download.smartQuery.noMatch'
  }
  if (result.locations.length > 0) {
    const selectable = new Set(locations.value)
    const named = result.locations.filter((item) => selectable.has(item))
    if (named.length > 0) selectedLocations.value = named
  }
  return ''
}

async function runSmartQuery(): Promise<Set<string>> {
  const text = smartQueryText.value ?? ''
  const result = parseQuery(text)

  const attributeMatches = matchAttributes(text)
  const { matched: matchedAttributes, byWordIndices } = attributeMatches
  const smartFilled = new Set<string>(
    [...byWordIndices].map((index) => attributes?.[index]?.name ?? ''),
  )
  if (result.parametersByWord && result.parameters.length > 0)
    smartFilled.add('parameters')

  queryMarks.value = findQueryMarks(text, result, attributeMatches)
  markedText.value = text

  if (smartMatching.state.value === 'on') {
    await addSemanticMatches(text, result, matchedAttributes, smartFilled)
  }

  if (result.parameters.length > 0) {
    selectedParameterQualifiers.value = result.parameters
  }
  const warning = applyLocationMatches(result, matchedAttributes)
  if (result.startDate && result.endDate) {
    startDate.value = result.startDate
    endDate.value = result.endDate
  }
  if (result.format) {
    selectedFormat.value = result.format
  }
  smartQueryWarning.value = warning || undefined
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

function buildRequest(): BasketEntry | undefined {
  if (!startDate.value || !endDate.value) return undefined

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
    errors.value.push('download.tooMany')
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
    locationCount: selectedLocations.value.length,
    parameterCount: selectedParameterQualifiers.value.length,
    fileName: `timeseries_${getFilenameTimestamp()}_${basketCounter}`,
    format: selectedFormat.value ?? 'csv',
    filter,
    startTime: startDate.value,
    endTime: endDate.value,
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
          message:
            error instanceof Error ? error.message : t('download.failed'),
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
  startDate.value = null
  endDate.value = null
}

function clearSelection() {
  selectedAttributes.value = (attributes ?? []).map(() => [])
  updateLocations()
  selectedLocations.value = []
  selectedParameterQualifiers.value = []
  clearPeriod()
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
  border: 1px solid var(--ui-border);
  border-radius: 8px;
  padding: 8px 12px;
  margin-bottom: 12px;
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

/* Selected rows take the tone of their card */
.field-card--what,
.field-card--where {
  --ui-active: rgba(var(--tone-rgb), 0.2);
  --ui-active-text: var(--ui-on-surface);
}

.field-title {
  font-size: 0.75rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  line-height: 2.5;
}

.field-card--what .field-title,
.field-card--where .field-title,
.field-card--when .field-title,
.field-card--format .field-title {
  color: rgb(var(--tone-rgb));
}

/* The check mark of the chip group stays; the tone marks the choice */
.field-card--format :deep([data-name='ui-chip'][data-pressed]) {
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

input.smart-query--marked {
  color: transparent;
  caret-color: var(--ui-on-surface);
}

.smart-query__marks {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  white-space: pre;
  overflow: hidden;
  pointer-events: none;
}

.spin-icon :deep([data-name='ui-icon']) {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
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
  padding-right: 12px;
  border-right: 1px solid var(--ui-border);
}

.download-root {
  height: 100%;
  overflow-y: auto;
}

.content-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 12px;
  flex: 1 0 auto;
  min-height: 400px;
}

@media (min-width: 960px) {
  .content-row {
    grid-template-columns: minmax(0, 4fr) minmax(0, 8fr);
  }
  .content-row--basket {
    grid-template-columns: minmax(0, 4fr) minmax(0, 5fr) minmax(0, 3fr);
  }
}

.basket-panel {
  border-left: 1px solid var(--ui-border);
  padding: 0 16px;
}

.sticky-footer {
  position: sticky;
  bottom: 0;
  z-index: 2;
  margin-top: 12px;
  padding: 12px 0;
  background: var(--ui-surface);
  border-top: 1px solid var(--ui-border);
}
</style>
