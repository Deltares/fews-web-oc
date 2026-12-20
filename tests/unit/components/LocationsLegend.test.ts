// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type App, createApp, h, nextTick, reactive } from 'vue'
import { createI18n } from 'vue-i18n'
import LocationsLegend from '@/components/wms/LocationsLegend.vue'
import en from '@/locales/en.json'

vi.mock('@/components/ui/icon/UiIcon.vue', () => ({
  default: {
    props: ['name'],
    template: '<img :src="name" />',
  },
}))

function isDeselected(label: Element): boolean | undefined {
  return label
    .closest('button')
    ?.classList.contains('locations-legend__group--deselected')
}

const defaultCategory = {
  category: 'station',
  value: 'station',
  iconLabel: 'Stations',
  iconName: 'station.svg',
  isPointCategory: true,
  hasPointFeatures: true,
  hasNonPointFeatures: false,
}

function category(
  overrides: Partial<typeof defaultCategory> & {
    thresholdIconName?: string
  } = {},
) {
  return { ...defaultCategory, ...overrides }
}

describe('LocationsLegend', () => {
  let app: App | undefined
  let container: HTMLDivElement

  function mountLegend(items: ReturnType<typeof category>[]) {
    const props = reactive({
      items,
      modelValue: items.map((item) => item.value),
      isDark: false,
    })
    app = createApp({
      render: () =>
        h(LocationsLegend, {
          ...props,
          'onUpdate:modelValue': (value) => (props.modelValue = value),
        }),
    })
    app.use(createI18n({ legacy: false, locale: 'en', messages: { en } }))
    app.mount(container)
    return props
  }

  beforeEach(() => {
    container = document.createElement('div')
  })

  afterEach(() => {
    app?.unmount()
    app = undefined
  })

  it('uses the location icon for the row and hides single-category controls', () => {
    mountLegend([category()])

    expect(
      container
        .querySelector('.locations-legend__group img')
        ?.getAttribute('src'),
    ).toBe('fews:station.svg')
    expect(
      container.querySelector('.locations-legend__group circle'),
    ).toBeNull()
    expect(
      container.querySelector<HTMLButtonElement>(
        '.locations-legend__categories button',
      )?.style.display,
    ).toBe('none')
  })

  it('keeps the location icon separate from threshold category icons', () => {
    mountLegend([
      category({ value: 'warning', thresholdIconName: 'warning.svg' }),
      category({ value: 'alarm', thresholdIconName: 'alarm.svg' }),
    ])

    expect(
      container
        .querySelector('.locations-legend__group img')
        ?.getAttribute('src'),
    ).toBe('fews:station.svg')
    expect(
      Array.from(
        container.querySelectorAll('.locations-legend__categories img'),
        (icon) => icon.getAttribute('src'),
      ),
    ).toEqual(['fews:warning.svg', 'fews:alarm.svg'])
    expect(
      Array.from(
        container.querySelectorAll<HTMLButtonElement>(
          '.locations-legend__categories button',
        ),
        (button) => button.style.display,
      ),
    ).toEqual(['', ''])
  })

  it('finds the location icon even when a non-point category comes first', () => {
    mountLegend([
      category({
        value: 'area',
        iconName: undefined,
        isPointCategory: false,
        hasPointFeatures: false,
        hasNonPointFeatures: true,
      }),
      category(),
    ])

    expect(
      container
        .querySelector('.locations-legend__group img')
        ?.getAttribute('src'),
    ).toBe('fews:station.svg')
  })

  it('falls back to point geometry when no location icon is configured', () => {
    mountLegend([category({ iconName: undefined })])

    expect(
      container.querySelector('.locations-legend__group circle'),
    ).not.toBeNull()
    expect(container.querySelector('.locations-legend__group img')).toBeNull()
  })

  it('retains the polygon fallback for non-point groups', () => {
    mountLegend([
      category({
        iconName: undefined,
        isPointCategory: false,
        hasPointFeatures: false,
        hasNonPointFeatures: true,
      }),
    ])

    expect(
      container.querySelector('.locations-legend__group polygon'),
    ).not.toBeNull()
    expect(
      container.querySelector('.locations-legend__group circle'),
    ).toBeNull()
  })

  it('still toggles the group when its location icon is clicked', async () => {
    const props = mountLegend([category()])
    container
      .querySelector<HTMLElement>('.locations-legend__group img')!
      .click()
    await nextTick()

    expect(props.modelValue).toEqual([])
    expect(
      container.querySelector(
        '.locations-legend__group .location-icon-selected',
      ),
    ).toBeNull()
  })

  it('groups by label first, then icon name, and reserves Other locations for neither', () => {
    mountLegend([
      category({ value: 'labeled-one' }),
      category({ value: 'labeled-two', iconName: 'other.svg' }),
      category({ value: 'unlabeled-one', iconLabel: undefined }),
      category({ value: 'unlabeled-two', iconLabel: undefined }),
      category({
        value: 'other-icon',
        iconLabel: undefined,
        iconName: 'other.svg',
      }),
      category({
        value: 'other-location',
        iconLabel: undefined,
        iconName: undefined,
      }),
      category({
        value: 'other-threshold',
        iconLabel: undefined,
        iconName: undefined,
        thresholdIconName: 'warning.svg',
      }),
    ])

    expect(
      Array.from(
        container.querySelectorAll('.locations-legend__title'),
        (label) => label.textContent?.trim(),
      ),
    ).toEqual([
      'Stations',
      'station.svg',
      'other.svg',
      en.search.otherLocations,
    ])
    expect(
      Array.from(
        container.querySelectorAll('.locations-legend__categories'),
        (append) => append.querySelectorAll('button').length,
      ),
    ).toEqual([2, 2, 1, 2])
  })

  it('toggles and dims only the matching icon-name or Other locations group', async () => {
    const props = mountLegend([
      category({ value: 'station-one', iconLabel: undefined }),
      category({ value: 'station-two', iconLabel: undefined }),
      category({
        value: 'other-icon',
        iconLabel: undefined,
        iconName: 'other.svg',
      }),
      category({
        value: 'other-location',
        iconLabel: undefined,
        iconName: undefined,
      }),
    ])
    const labels = container.querySelectorAll<HTMLElement>(
      '.locations-legend__title',
    )
    labels[0].click()
    await nextTick()

    expect(props.modelValue).toEqual(['other-icon', 'other-location'])
    expect(isDeselected(labels[0])).toBe(true)
    expect(isDeselected(labels[1])).toBe(false)

    labels[2].click()
    await nextTick()
    expect(props.modelValue).toEqual(['other-icon'])

    labels[0].click()
    await nextTick()
    expect(props.modelValue).toEqual([
      'other-icon',
      'station-one',
      'station-two',
    ])
  })
})
