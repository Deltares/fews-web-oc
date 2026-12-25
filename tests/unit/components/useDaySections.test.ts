// @vitest-environment jsdom
import { createApp, ref, type Ref } from 'vue'
import { createI18n } from 'vue-i18n'
import { expect, it } from 'vitest'
import { useDaySections } from '@/components/logdisplay/useDaySections'
import type { UiScrollSection } from '@/components/ui/scroll-index'
import { displayDateFormats } from '@/lib/date/formats'
import type { VirtualScrollItem } from '@/services/useLogDisplayLogs'

it('makes a section of every date separator', () => {
  const items = ref<VirtualScrollItem[]>([
    { type: 'dateSeparator', date: '2026-01-14' },
    { type: 'logItem', logs: [] },
    { type: 'dateSeparator', date: '2026-01-13' },
  ])
  let sections!: Readonly<Ref<UiScrollSection[]>>
  const app = createApp({
    setup() {
      sections = useDaySections(items)
      return () => null
    },
  })
  app.use(
    createI18n({
      legacy: false,
      locale: 'en',
      datetimeFormats: { en: displayDateFormats },
    }),
  )
  app.mount(document.createElement('div'))

  expect(sections.value.map(({ index }) => index)).toEqual([0, 2])
  expect(sections.value[0].shortLabel).toBe('Jan 14')
  expect(sections.value[0].label).toContain('Jan 14, 2026')
  items.value = items.value.slice(1)
  expect(sections.value.map(({ index }) => index)).toEqual([1])
  app.unmount()
})
