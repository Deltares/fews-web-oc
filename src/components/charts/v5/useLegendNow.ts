import { computed, ref } from 'vue'
import {
  countRows,
  fitWider,
  type LegendItem,
  type WiderOptions,
} from '@/lib/charts/v5/legend'
import type { LegendValue, ValueRoom } from '@/lib/charts/v5/legendValues'
import { useLegendValueText } from '@/lib/charts/v5/useLegendValueText'
import type { NowValue } from '@/lib/charts/v5/useNowValues'
import { getWidth } from '../fittedButton'

export interface LegendNowOptions {
  items: () => LegendItem[]
  /** What each item has now; undefined when the legend has other values */
  values: () => Map<string, NowValue> | undefined
  getUnits: (item: LegendItem) => { unit: string; shortUnit: string }
}

/** What an entry gets for its value now */
interface EntryValue {
  value: LegendValue
  valueText: string
  room: ValueRoom
}

/** An entry that is shown */
export interface ShownEntry {
  item: LegendItem
  width: number
  /** A shortened name can take less than its width: it gets no value */
  leastWidth?: number
}

interface FitNowOptions extends Pick<WiderOptions, 'gap' | 'available'> {
  /** Of the button after the entries, when it is there: how wide it can be */
  moreWidths?: { least: number; most: number }
  hasRoomInTitle: boolean
}

type Entries = ReadonlyMap<string | undefined, HTMLElement>

/** Of an entry with its value, only there to know how wide it is */
const getKey = (id: string, inTitle: boolean) =>
  `${inTitle ? 'now-in-title' : 'now'}:${id}`

/**
 * The values of now in a legend: only where they take no other row and no
 * letters of a name. When not all of them fit, the word "now" can be in the
 * title once, if that gives more of them a place.
 */
export function useLegendNow({ items, values, getUnits }: LegendNowOptions) {
  const getValueText = useLegendValueText()
  const shownIds = ref<ReadonlySet<string>>(new Set())
  const isInTitle = ref(false)

  function getEntryValue(
    item: LegendItem,
    inTitle: boolean,
  ): EntryValue | undefined {
    const now = values()?.get(item.id)
    if (!now) return undefined
    const { shortUnit } = getUnits(item)
    const { says } = now.value
    const shown = {
      ...now.value,
      says: inTitle && says === 'now' ? undefined : says,
    }
    // The widest it can be, so the legend does not change while time passes
    const room = now.widest.map((text) =>
      getValueText({ ...shown, text }, shortUnit).replaceAll(/\d/g, '0'),
    )
    return {
      value: now.value,
      valueText: getValueText(shown, shortUnit),
      room: [room],
    }
  }

  /** To measure: each entry with its value, in both ways */
  const sizes = computed(() =>
    [false, true].flatMap((inTitle) =>
      items().flatMap((item) => {
        const entry = getEntryValue(item, inTitle)
        return entry ? [{ key: getKey(item.id, inTitle), item, entry }] : []
      }),
    ),
  )
  const shown = computed(
    () =>
      new Map(
        items()
          .filter(({ id }) => shownIds.value.has(id))
          .map((item) => [item.id, getEntryValue(item, isInTitle.value)]),
      ),
  )

  const getEntryWidth = (entries: Entries, id: string, inTitle: boolean) => {
    const entry = entries.get(getKey(id, inTitle))
    return entry && getWidth(entry)
  }

  function fit(
    entries: Entries,
    shownEntries: ShownEntry[],
    { moreWidths, hasRoomInTitle, ...room }: FitNowOptions,
  ) {
    // Never less than what is there: another row would make the plot lower
    const least = shownEntries.map(
      ({ width, leastWidth = width }) => leastWidth,
    )
    const rows = countRows(
      [...least, ...(moreWidths ? [moreWidths.least] : [])],
      room,
    )
    const options = { ...room, rows, moreWidth: moreWidths?.most }
    const getIds = (inTitle: boolean) => {
      const hasRoom = fitWider(
        shownEntries.map(({ width }) => width),
        shownEntries.map(({ item, leastWidth }) =>
          leastWidth === undefined
            ? getEntryWidth(entries, item.id, inTitle)
            : undefined,
        ),
        options,
      )
      return shownEntries
        .filter((_, index) => hasRoom[index])
        .map(({ item }) => item.id)
    }
    const inEntries = getIds(false)
    const underTitle = hasRoomInTitle ? getIds(true) : []
    isInTitle.value = underTitle.length > inEntries.length
    shownIds.value = new Set(isInTitle.value ? underTitle : inEntries)
  }

  return {
    /** By item: only of the entries that have room for it */
    shown,
    sizes,
    /** The title says "now" for all values without a time of their own */
    isInTitle: computed(
      () =>
        isInTitle.value &&
        [...shown.value.values()].some(
          (entry) =>
            entry?.value.state === 'value' && entry.value.says === 'now',
        ),
    ),
    /** For the list of all series */
    all: computed(() => {
      const all = values()
      return all && new Map([...all].map(([id, { value }]) => [id, value]))
    }),
    fit,
  }
}
