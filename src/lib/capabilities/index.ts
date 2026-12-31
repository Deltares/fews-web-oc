import {
  WMSProvider,
  type GetCapabilitiesResponse,
  type Layer,
} from '@deltares/fews-wms-requests'
import { toZonedDateRangeString } from '@/lib/date'
import { formatDisplayDate } from '@/lib/date/formatDisplayDate'
import { configManager } from '@/services/application-config'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'

export function getForecastTime(capabilities: Layer | undefined) {
  const forecastTime = capabilities?.keywordList?.[0].forecastTime
  if (!forecastTime) return

  return new Date(forecastTime)
}

export function getForecastTimeString(
  capabilities: Layer | undefined,
  translate: (key: string) => string,
) {
  const forecastTime = getForecastTime(capabilities)
  if (!forecastTime) return

  if (Number.isNaN(forecastTime.getTime())) {
    return translate('wms.analysisTimeNotAvailable')
  }

  return formatDisplayDate(forecastTime, 'dateTimeZone')
}

export function getValueTimeRangeString(
  capabilities: Layer | undefined,
  translate: (key: string) => string,
) {
  if (capabilities?.completelyMissing ?? false)
    return translate('wms.noDataAvailable')

  return toZonedDateRangeString(
    capabilities?.firstValueTime,
    capabilities?.lastValueTime,
  )
}

let cachedCapabilities: GetCapabilitiesResponse | null = null
let capabilitiesPromise: Promise<GetCapabilitiesResponse> | null = null

export async function fetchWmsCapabilitiesHeaders() {
  if (cachedCapabilities) {
    return cachedCapabilities
  }
  if (capabilitiesPromise) {
    return await capabilitiesPromise
  }

  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  const wmsUrl = `${baseUrl}/wms`
  const provider = new WMSProvider(wmsUrl, {
    transformRequestFn: createTransformRequestFn(),
  })

  capabilitiesPromise = provider.getCapabilities({ onlyHeaders: true })

  try {
    const capabilities = await capabilitiesPromise
    cachedCapabilities = capabilities
    return capabilities
  } finally {
    capabilitiesPromise = null
  }
}

export function getTimesFromCapabilities(
  capabilities: Layer | undefined,
): Date[] {
  if (!capabilities?.times) return []

  const dates = capabilities.times
    .map((time) => new Date(time))
    .filter((date) => !Number.isNaN(date.getTime()))
  const valueTimeRange = getValueTimeRangeFromCapabilities(capabilities)
  if (!valueTimeRange) return dates

  const [firstValueDate, lastValueDate] = valueTimeRange

  return dates.filter((date) => date >= firstValueDate && date <= lastValueDate)
}

export function getValueTimeRangeFromCapabilities(
  capabilities: Layer | undefined,
): [Date, Date] | undefined {
  if (!capabilities) return

  const parseDate = (value: string | null | undefined) => {
    if (!value) return
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? undefined : date
  }
  const dates = capabilities.times
    ?.map((time) => new Date(time))
    .filter((date) => !Number.isNaN(date.getTime()))
  const firstValueDate = parseDate(capabilities.firstValueTime) ?? dates?.[0]
  const lastValueDate = parseDate(capabilities.lastValueTime) ?? dates?.at(-1)

  if (!firstValueDate || !lastValueDate) return

  return [firstValueDate, lastValueDate]
}
