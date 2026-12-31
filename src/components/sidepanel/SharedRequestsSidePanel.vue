<template>
  <div class="tw:flex tw:h-full tw:flex-col tw:overflow-hidden">
    <div
      class="tw:flex tw:shrink-0 tw:flex-wrap tw:items-center tw:gap-2 tw:p-2"
    >
      <UiChip variant="tonal" color="primary">
        {{ t('sharedRequests.inFlightCount', { count: activeCount }) }}
      </UiChip>
      <span class="tw:text-xs tw:text-muted">
        {{ t('sharedRequests.recent', { count: history.length, max: 100 }) }}
      </span>
      <UiSpacer />
      <UiIconButton
        icon="mdi-delete-sweep-outline"
        size="sm"
        variant="text"
        :label="t('sharedRequests.clearEnded')"
        :disabled="!hasEndedRequests"
        @click="clearEndedSharedRequestHistory"
      />
    </div>
    <UiDivider />
    <section class="request-history-chart-section">
      <div class="tw:flex tw:items-center tw:justify-between tw:px-3 tw:pt-2">
        <span class="tw:text-xs tw:font-medium">{{
          t('sharedRequests.history')
        }}</span>
        <span class="tw:text-xs tw:text-muted">
          {{ t('sharedRequests.dataSize') }}
        </span>
      </div>
      <div ref="chartContainer" class="request-history-chart-container">
        <svg
          v-if="history.length && chartWidth > 0"
          ref="chartSvg"
          class="request-history-chart"
          :viewBox="`0 0 ${chartWidth} ${chartHeight}`"
          role="img"
          :aria-label="t('sharedRequests.chartLabel')"
        />
        <p v-else class="tw:text-xs tw:text-muted tw:m-0 tw:px-3 tw:py-2">
          {{ t('sharedRequests.noHistory') }}
        </p>
      </div>
    </section>
    <UiDivider />
    <div class="tw:flex-1 tw:overflow-y-auto">
      <UiExpansionPanels v-if="history.length" multiple>
        <UiExpansionPanel
          v-for="entry in history"
          :key="entry.id"
          :value="String(entry.id)"
        >
          <template #title>
            <div class="shared-request-title__content">
              <div class="tw:flex tw:items-center tw:gap-1 tw:min-w-0">
                <UiChip color="primary" square class="tw:shrink-0">
                  FEWS PI
                </UiChip>
                <UiChip square class="tw:truncate tw:min-w-0">
                  {{ getUrlMetadata(entry.key).path }}
                </UiChip>
                <UiChip
                  square
                  class="tw:shrink-0"
                  :aria-label="
                    t('sharedRequests.queryParameters', {
                      count: getUrlMetadata(entry.key).query.length,
                    })
                  "
                >
                  <UiIcon size="sm" name="mdi-filter-variant" />
                  {{ getUrlMetadata(entry.key).query.length || '' }}
                </UiChip>
              </div>
              <div
                class="shared-request-title__status tw:text-xs tw:text-muted"
              >
                <span>{{ getStateText(entry) }}</span>
                <span>{{
                  t('sharedRequests.elapsed', { duration: getDuration(entry) })
                }}</span>
                <span>{{
                  t('sharedRequests.subscriberCounts', {
                    active: entry.subscriberCount,
                    peak: entry.peakSubscriberCount,
                  })
                }}</span>
              </div>
            </div>
          </template>

          <section class="shared-request-section">
            <h3 class="shared-request-section__title">
              {{ t('sharedRequests.request') }}
            </h3>
            <table class="shared-request-table tw:text-xs">
              <tbody>
                <tr>
                  <th>{{ t('sharedRequests.method') }}</th>
                  <td>{{ t('sharedRequests.notExposed') }}</td>
                </tr>
                <tr>
                  <th>{{ t('sharedRequests.endpoint') }}</th>
                  <td>{{ getUrlMetadata(entry.key).path }}</td>
                </tr>
                <tr>
                  <th>{{ t('sharedRequests.started') }}</th>
                  <td>{{ formatTimestamp(entry.startedAt) }}</td>
                </tr>
                <tr>
                  <th>{{ t('sharedRequests.subscribers') }}</th>
                  <td>
                    {{
                      t('sharedRequests.subscriberCountsShort', {
                        active: entry.subscriberCount,
                        peak: entry.peakSubscriberCount,
                      })
                    }}
                  </td>
                </tr>
              </tbody>
            </table>
            <table
              v-if="getUrlMetadata(entry.key).query.length"
              class="shared-request-table shared-request-query-table tw:text-xs"
            >
              <thead>
                <tr>
                  <th>{{ t('sharedRequests.queryParameter') }}</th>
                  <th>{{ t('sharedRequests.value') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="(param, index) in getUrlMetadata(entry.key).query"
                  :key="`${entry.id}-${param.name}-${index}`"
                >
                  <td class="shared-request-query-name">{{ param.name }}</td>
                  <td class="shared-request-query-value">
                    {{ param.value }}
                  </td>
                </tr>
              </tbody>
            </table>
          </section>
          <section class="shared-request-section">
            <h3 class="shared-request-section__title">
              {{ t('sharedRequests.response') }}
            </h3>
            <table class="shared-request-table tw:text-xs">
              <tbody>
                <tr>
                  <th>{{ t('sharedRequests.lifecycle') }}</th>
                  <td>
                    {{ getStateText(entry) }}
                  </td>
                </tr>
                <tr v-if="entry.endedAt !== undefined">
                  <th>{{ t('sharedRequests.ended') }}</th>
                  <td>{{ formatTimestamp(entry.endedAt) }}</td>
                </tr>
                <tr>
                  <th>{{ t('sharedRequests.duration') }}</th>
                  <td>{{ getDuration(entry) }}</td>
                </tr>
                <tr>
                  <th>{{ t('sharedRequests.outcome') }}</th>
                  <td>{{ t('sharedRequests.notRetained') }}</td>
                </tr>
              </tbody>
            </table>
          </section>
        </UiExpansionPanel>
      </UiExpansionPanels>
      <div v-else class="tw:text-muted">
        {{ t('sharedRequests.none') }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import UiIconButton from '@/components/ui/button/UiIconButton.vue'
import UiChip from '@/components/ui/chip/UiChip.vue'
import UiDivider from '@/components/ui/divider/UiDivider.vue'
import UiExpansionPanel from '@/components/ui/expansion/UiExpansionPanel.vue'
import UiExpansionPanels from '@/components/ui/expansion/UiExpansionPanels.vue'
import UiIcon from '@/components/ui/icon/UiIcon.vue'
import UiSpacer from '@/components/ui/layout/UiSpacer.vue'

import { getDisplayTimeZone, toDisplayDateTime } from '@/lib/date/timeZone'
import { toHumanReadableDateTime } from '@/lib/date'
import { axisBottom, axisLeft, line, scaleLinear, scaleTime, select } from 'd3'
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useResizeObserver } from '@vueuse/core'
import { localeMessagesRevision } from '@/plugins/i18n'
import {
  clearEndedSharedRequestHistory,
  sharedRequestHistory,
  type SharedRequestHistoryEntry,
} from '@/services/useSharedRequestHistory'

const { t, locale } = useI18n()

const history = sharedRequestHistory
// oxlint-disable-next-line weboc/no-computer-clock -- how long requests of this browser take
const now = ref(Date.now())
const chartContainer = ref<HTMLElement>()
const chartSvg = ref<SVGSVGElement>()
const chartWidth = ref(0)
const chartHeight = 136
const activeCount = computed(
  () => history.value.filter((entry) => entry.state === 'in-flight').length,
)
const hasEndedRequests = computed(
  () => activeCount.value < history.value.length,
)
useResizeObserver(chartContainer, ([entry]) => {
  chartWidth.value = Math.floor(entry.contentRect.width)
})

watch(
  [
    history,
    chartWidth,
    getDisplayTimeZone,
    locale,
    // The texts of a language can come after the switch to it
    localeMessagesRevision,
  ],
  drawRequestHistoryChart,
  { flush: 'post' },
)

let timer: ReturnType<typeof setInterval> | undefined

onMounted(() => {
  timer = setInterval(() => {
    // oxlint-disable-next-line weboc/no-computer-clock -- how long requests of this browser take
    now.value = Date.now()
  }, 1000)
})

onUnmounted(() => {
  if (timer !== undefined) clearInterval(timer)
})

function getUrlMetadata(key: string) {
  try {
    const url = new URL(key, window.location.origin)
    const segments = url.pathname.split('/').filter(Boolean)
    const versionIndex = segments.indexOf('v1')
    const relevantSegments =
      versionIndex >= 0 ? segments.slice(versionIndex + 1) : segments
    return {
      path: `/${relevantSegments.join('/')}`,
      query: [...url.searchParams.entries()].map(([name, value]) => ({
        name,
        value:
          /token|authorization|password|secret|signature|api[_-]?key/i.test(
            name,
          )
            ? '[redacted]'
            : value,
      })),
    }
  } catch {
    return {
      path: key.split('?')[0],
      query: [],
    }
  }
}

function getStateText(entry: SharedRequestHistoryEntry): string {
  return entry.state === 'in-flight'
    ? t('sharedRequests.inFlight')
    : t('sharedRequests.ended')
}

function getDuration(entry: SharedRequestHistoryEntry): string {
  const endTime = entry.endedAt ?? now.value
  const seconds = Math.max(0, Math.floor((endTime - entry.startedAt) / 1000))
  const minutes = Math.floor(seconds / 60)
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`
}

function formatTimestamp(timestamp: number): string {
  return toHumanReadableDateTime(timestamp)
}

interface RequestChartPoint {
  startedAt: Date
  sizeUnits: number
  path: string
}

function drawRequestHistoryChart(): void {
  const svgElement = chartSvg.value
  const width = chartWidth.value
  if (!svgElement || width < 120) return

  const margin = { top: 8, right: 8, bottom: 24, left: 30 }
  const innerWidth = width - margin.left - margin.right
  const innerHeight = chartHeight - margin.top - margin.bottom
  const points: RequestChartPoint[] = [...history.value]
    .sort((left, right) => left.startedAt - right.startedAt)
    .map((entry) => ({
      startedAt: new Date(entry.startedAt),
      sizeUnits: 1,
      path: getUrlMetadata(entry.key).path,
    }))

  const svg = select(svgElement)
    .attr('width', width)
    .attr('height', chartHeight)
  svg.selectAll('*').remove()

  const firstPoint = points[0]
  const lastPoint = points.at(-1)
  if (!firstPoint || !lastPoint) return

  const firstTime = firstPoint.startedAt.getTime()
  const lastTime = lastPoint.startedAt.getTime()
  const timePadding = Math.max((lastTime - firstTime) * 0.05, 1000)
  const x = scaleTime()
    .domain([
      new Date(firstTime - timePadding),
      new Date(lastTime + timePadding),
    ])
    .range([0, innerWidth])
  const y = scaleLinear().domain([0, 1.2]).range([innerHeight, 0])
  const plot = svg
    .append('g')
    .attr('transform', `translate(${margin.left},${margin.top})`)

  plot
    .append('g')
    .attr('class', 'request-history-grid')
    .call(
      axisLeft(y)
        .tickValues([0, 1])
        .tickSize(-innerWidth)
        .tickFormat((value) => `${value}`),
    )

  plot
    .append('g')
    .attr('class', 'request-history-x-axis')
    .attr('transform', `translate(0,${innerHeight})`)
    .call(
      axisBottom(x)
        .ticks(4)
        .tickFormat((d) => toDisplayDateTime(d as Date).toFormat('HH:mm:ss')),
    )

  const requestLine = line<RequestChartPoint>()
    .x((point) => x(point.startedAt))
    .y((point) => y(point.sizeUnits))

  plot
    .append('path')
    .datum(points)
    .attr('class', 'request-history-line')
    .attr('d', requestLine)

  plot
    .selectAll<SVGCircleElement, RequestChartPoint>(
      'circle.request-history-point',
    )
    .data(points)
    .join('circle')
    .attr('class', 'request-history-point')
    .attr('cx', (point) => x(point.startedAt))
    .attr('cy', (point) => y(point.sizeUnits))
    .attr('r', 3)
    .append('title')
    .text(
      (point) =>
        `${point.path}\n${formatTimestamp(point.startedAt.getTime())}\n${t('sharedRequests.unit')}`,
    )
}
</script>

<style scoped>
.request-history-chart-section {
  flex: 0 0 auto;
}

.request-history-chart-container {
  min-height: 112px;
  padding: 0 8px;
}

.request-history-chart {
  display: block;
  width: 100%;
  height: 136px;
  color: var(--ui-on-surface);
}

.request-history-grid :deep(.domain),
.request-history-grid :deep(.tick line) {
  stroke: var(--ui-border);
}

.request-history-x-axis :deep(.domain),
.request-history-x-axis :deep(.tick line) {
  stroke: var(--ui-border);
}

.request-history-chart :deep(text) {
  fill: var(--ui-muted);
  font-size: 9px;
}

.request-history-line {
  fill: none;
  stroke: var(--ui-primary);
  stroke-width: 1.5;
}

.request-history-point {
  fill: var(--ui-primary);
  stroke: var(--ui-surface);
  stroke-width: 1;
}

.shared-request-title {
  align-items: stretch;
}

.shared-request-title__content {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}

.shared-request-title__status {
  display: flex;
  flex-wrap: wrap;
  column-gap: 12px;
  row-gap: 2px;
}

.shared-request-section + .shared-request-section {
  margin-top: 12px;
}

.shared-request-section__title {
  margin-bottom: 4px;
  font-size: 0.75rem;
  font-weight: 600;
}

.shared-request-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;
}

.shared-request-table td,
.shared-request-table th {
  padding: 2px 8px;
  text-align: left;
  vertical-align: top;
  border-top: 1px solid var(--ui-border);
}

.shared-request-table th {
  width: 104px;
  color: var(--ui-muted);
  font-weight: 400;
}

.shared-request-table td {
  overflow-wrap: anywhere;
}

.shared-request-query-table {
  table-layout: auto;
}

.shared-request-query-table th {
  width: auto;
}

.shared-request-query-name {
  color: var(--ui-muted);
  white-space: nowrap;
}

.shared-request-query-value {
  overflow-wrap: anywhere;
}
</style>
