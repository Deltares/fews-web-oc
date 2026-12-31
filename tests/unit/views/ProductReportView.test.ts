// @vitest-environment jsdom
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from 'vite-plus/test'
import {
  PiArchiveWebserviceProvider,
  type ArchiveProductsMetadataEntry,
} from '@deltares/fews-pi-requests'
import { createPinia } from 'pinia'
import { createApp, h, nextTick, ref, shallowRef } from 'vue'
import { clickDownloadUrl } from '@/lib/download'
import type { ReportDisplay } from '@/lib/products/documentDisplay'
import { i18n, setI18nLanguage } from '@/plugins/i18n'
import { systemTimeAuthority } from '@/services/system-time'
import { useAlertsStore } from '@/stores/alerts'
import ProductReportView from '@/views/ProductReportView.vue'

const openEmailClient = vi.hoisted(() => vi.fn())

vi.mock('vue-router', () => ({
  onBeforeRouteUpdate: vi.fn(),
  onBeforeRouteLeave: vi.fn(),
}))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://fews.test/' },
}))
vi.mock('@/services/useReportActions', () => ({
  useReportActions: () => ({
    logDisplay: ref(),
    actionIsActive: ref(false),
    openEmailClient,
  }),
}))
vi.mock('@/lib/download', () => ({ clickDownloadUrl: vi.fn() }))
vi.mock('@/lib/requests/transformRequest', () => ({
  createTransformRequestFn: () => async (request: Request) => request,
}))

// jsdom does not have it, and a menu uses it
HTMLElement.prototype.scrollIntoView ??= vi.fn()

const entry = (
  day: number,
  file: string,
  more: Partial<ArchiveProductsMetadataEntry> = {},
): ArchiveProductsMetadataEntry => ({
  version: '1',
  areaId: 'Basin',
  sourceId: 'Forecasts',
  relativePathMetaDataFile: `${day}/${file}/metaData.xml`,
  relativePathProducts: file ? [`${day}/${file}`] : [],
  dataSetCreationTime: `2026-02-0${day}T09:00:00Z`,
  timeZero: `2026-02-0${day}T09:00:00Z`,
  attributes: [
    { key: 'productId', value: 'bulletin' },
    { key: 'name', value: 'Bulletin' },
  ],
  ...more,
})
const older = entry(3, 'a.html')
const newer = entry(4, 'b.html')

const makeConfig = (days = 7, report: object = {}): ReportDisplay =>
  ({
    id: 'report',
    name: 'Report',
    type: 'report',
    relativeViewPeriod: { unit: 'day', start: `-${days}`, end: '0' },
    editPermissions: true,
    report: {
      archiveProduct: {
        id: 'bulletin',
        areaId: 'Basin',
        sourceId: 'Forecasts',
      },
      ...report,
    },
  }) as unknown as ReportDisplay

let list: ArchiveProductsMetadataEntry[] = []
const listRequest = vi.fn(async (_filter: unknown) => ({
  productsMetadata: list,
}))

/** Requests that the test answers itself, by the end of the URL */
let answers: Map<string, (response: Response) => void>
const posted: URL[] = []
const postedTexts: string[] = []
let isSaveFailing = false
/** Saving waits for it */
let saveAnswer: Promise<void> | undefined

async function answer(file: string, body: string, status = 200) {
  const isAsked = (url: string) => url.endsWith(file)
  await vi.waitFor(() => expect([...answers.keys()].some(isAsked)).toBe(true))
  const url = [...answers.keys()].find(isAsked)!
  answers.get(url)!(new Response(body, { status }))
  answers.delete(url)
  await settle()
}

/** The answers pass through a few promises */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20))

let unmount = () => {}

beforeEach(async () => {
  await setI18nLanguage(i18n, 'en')
  systemTimeAuthority.setFallbackRunningNow(new Date('2026-02-05T09:00:00Z'))
  vi.spyOn(
    PiArchiveWebserviceProvider.prototype,
    'getProductsMetaData',
  ).mockImplementation(listRequest as never)
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:product')
  answers = new Map()
  vi.stubGlobal('fetch', async (request: Request) => {
    if (request.method === 'POST') {
      const url = new URL(request.url)
      posted.push(url)
      const body = new URLSearchParams(await request.text())
      postedTexts.push(body.get('productContent')!)
      await saveAnswer
      if (isSaveFailing) return new Response('No', { status: 500 })
      const saved = [older, newer].find((item) =>
        item.relativePathProducts[0].endsWith(
          url.searchParams.get('fileName')!,
        ),
      )!
      return Response.json({
        productsMetadata: [
          { ...saved, relativePathMetaDataFile: 'saved/metaData.xml' },
        ],
      })
    }
    return new Promise((resolve) => answers.set(request.url, resolve))
  })
  list = [older, newer]
})
afterEach(() => {
  unmount()
  sessionStorage.clear()
  posted.length = 0
  postedTexts.length = 0
  isSaveFailing = false
  saveAnswer = undefined
  listRequest.mockClear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

async function mount(
  initial: ReportDisplay | undefined,
  errorHandler?: (error: unknown) => void,
  showAllVersions = false,
) {
  const config = shallowRef(initial)
  const root = document.body.appendChild(document.createElement('div'))
  const app = createApp({
    render: () =>
      h(ProductReportView, { config: config.value, showAllVersions }),
  })
  app.config.errorHandler = errorHandler
  app.use(i18n)
  app.use(createPinia())
  app.mount(root)
  unmount = () => {
    app.unmount()
    root.remove()
  }
  await settle()
  return { root, config }
}

const button = (text: string) =>
  [...document.querySelectorAll('button')].find((element) =>
    element.textContent?.trim().startsWith(text),
  )
/** The button that names the product and opens the list */
const menuButton = () =>
  [...document.querySelectorAll('button')].find((element) =>
    element.textContent?.includes('· Version'),
  )
const header = () => menuButton()?.textContent?.trim()
const lastBlob = () =>
  vi.mocked(URL.createObjectURL).mock.lastCall![0] as unknown as Blob

const choose = (label: string) => pick(menuButton()!, label)

/** Picks an item of a menu */
async function pick(trigger: HTMLElement, label: string) {
  trigger.click()
  const findItem = () => {
    const items = [
      ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ]
    return (
      items.find((item) => item.textContent?.trim() === label) ??
      items.find((item) => item.textContent?.includes(label))
    )
  }
  await vi.waitFor(() => expect(findItem()).toBeDefined())
  findItem()!.click()
  await settle()
}

type EditorElement = HTMLElement & {
  editor: { commands: { insertContent: (text: string) => void } }
}
const editor = () => document.querySelector<EditorElement>('.tiptap')

async function edit(text = 'My edit ') {
  button('Edit')!.click()
  await vi.waitFor(() => expect(editor()).not.toBeNull())
  editor()!.editor.commands.insertContent(text)
  await nextTick()
}

async function save() {
  await vi.waitFor(() => expect(button('Save')!.disabled).toBe(false))
  button('Save')!.click()
}

describe('the list of the report page', () => {
  test('asks for the configured product', async () => {
    await mount(makeConfig())
    expect(listRequest).toHaveBeenCalledTimes(1)
    expect(listRequest.mock.lastCall![0]).toMatchObject({
      startForecastTime: '2026-01-29T09:00:00Z',
      attribute: { productId: 'bulletin' },
    })
  })

  test.each([
    ['without a config', undefined],
    [
      'without an archive product',
      makeConfig(7, { archiveProduct: undefined, reportModuleInstanceId: 'x' }),
    ],
  ])('says that there is no report %s', async (_, config) => {
    const { root } = await mount(config)
    expect(root.textContent).toContain('No report available')
    expect(listRequest).not.toHaveBeenCalled()
  })

  test('says that there is no report in the period', async () => {
    list = []
    const { root } = await mount(makeConfig())
    expect(root.textContent).toContain('No report available')
    expect(root.querySelector('iframe, img')).toBeNull()
    expect(button('Edit')).toBeUndefined()
    expect(header()).toBeUndefined()
  })

  test('leaves out products of another area or source', async () => {
    list = [
      older,
      entry(4, 'b.html', { areaId: 'Coast' }),
      entry(5, 'c.html', { sourceId: 'Drafts' }),
    ]
    await mount(makeConfig())
    await answer('a.html', '<p>Report A</p>')
    expect(header()).toContain('Version 1')
    expect(await lastBlob().text()).toBe('<p>Report A</p>')
  })

  test('opens the latest version of the newest report', async () => {
    list = [
      entry(4, 'v10.html', { version: '10' }),
      entry(4, 'v9.html', { version: '9' }),
      older,
    ]
    await mount(makeConfig())
    await answer('v10.html', '<p>Ten</p>')
    expect(header()).toContain('Version 10')
  })

  test('shows an error, and reads the list again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    listRequest.mockRejectedValueOnce(new Error('offline'))
    // useProducts also passes the failure on to Vue
    const { root } = await mount(makeConfig(), () => {})
    expect(root.textContent).toContain(
      'The list of reports could not be loaded.',
    )

    // Fails again: still an error, and not loading forever
    listRequest.mockRejectedValueOnce(new Error('offline'))
    button('Try again')!.click()
    await nextTick()
    expect(root.textContent).toContain('Loading report')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Product')
    await settle()

    button('Try again')!.click()
    await answer('b.html', '<p>Report B</p>')
    expect(root.querySelector('iframe')?.title).toBe('Product Viewer')
  })
})

describe('the report', () => {
  test.each([
    ['report.html', 'iframe[title="Product Viewer"]', true],
    [
      'report.PDF',
      'iframe[src="blob:product#view=FitH&zoom=page-width"]',
      false,
    ],
    ['chart.png', 'img[alt="Bulletin"]', false],
    ['notes.txt', 'iframe[title="Document Viewer"][src="blob:product"]', false],
  ])('shows %s by its extension', async (file, selector, isEditable) => {
    list = [entry(4, file)]
    const { root } = await mount(makeConfig())
    expect(root.textContent).toContain('Loading report')
    await answer(file, 'content')

    expect(root.querySelectorAll('iframe, img')).toHaveLength(1)
    expect(root.querySelector(selector)).not.toBeNull()
    expect(button('Edit') !== undefined).toBe(isEditable)
    expect(root.textContent).not.toContain('Loading report')
  })

  test('has no edit button without permission', async () => {
    await mount({ ...makeConfig(), editPermissions: false })
    await answer('b.html', '<p>Report B</p>')
    expect(button('Edit')).toBeUndefined()
  })

  test('says that a product without a file has no report', async () => {
    list = [entry(4, '')]
    const { root } = await mount(makeConfig())
    expect(root.textContent).toContain('No report available')
    expect(answers.size).toBe(0)
  })

  test('ignores a late answer of a report that is no longer selected', async () => {
    const { root } = await mount(makeConfig())
    await choose('Feb 3')
    expect(root.textContent).toContain('Loading report')
    expect(button('Edit')).toBeUndefined()

    await answer('a.html', '<p>Report A</p>')
    await answer('b.html', '<p>Report B</p>')
    expect(await lastBlob().text()).toBe('<p>Report A</p>')

    // So Save cannot overwrite A with the text of B
    await edit()
    expect(editor()!.textContent).toContain('Report A')
  })

  test('shows an error instead of the report, and tries again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { root } = await mount(makeConfig())
    await answer('b.html', '<p>Log in</p>', 401)
    expect(root.textContent).toContain('This report could not be loaded.')
    expect(root.querySelector('iframe')).toBeNull()
    expect(button('Edit')).toBeUndefined()

    button('Try again')!.click()
    await answer('b.html', '<p>Report B</p>')
    expect(root.querySelector('iframe')).not.toBeNull()
  })
})

describe('a change of the period', () => {
  test('keeps the chosen report', async () => {
    const { config } = await mount(makeConfig())
    await choose('Feb 3')
    const chosen = header()
    list = [entry(2, 'z.html'), older, newer, entry(5, 'c.html')]
    config.value = makeConfig(14)
    await settle()
    expect(listRequest).toHaveBeenCalledTimes(2)
    expect(header()).toBe(chosen)
  })

  test('goes to the newest report when the chosen one is gone', async () => {
    const { root, config } = await mount(makeConfig())
    await choose('Feb 3')
    list = [newer]
    config.value = makeConfig(1)
    await settle()
    await answer('b.html', '<p>Report B</p>')
    expect(await lastBlob().text()).toBe('<p>Report B</p>')

    list = []
    config.value = makeConfig(0)
    await settle()
    expect(root.textContent).toContain('No report available')
    expect(root.querySelector('iframe')).toBeNull()
  })

  test('leaves unsaved edits alone', async () => {
    const { config } = await mount(makeConfig())
    await choose('Feb 3')
    await answer('a.html', '<p>Report A</p>')
    await edit()
    const edited = editor()!.textContent
    list = [newer]
    config.value = makeConfig(1)
    await settle()
    expect(editor()!.textContent).toBe(edited)

    // Under the name and time of the edited report
    await save()
    await vi.waitFor(() => expect(posted).toHaveLength(1))
    expect(posted[0].searchParams.get('timeZero')).toBe(older.timeZero)
    expect(posted[0].searchParams.get('fileName')).toBe('a.html')
  })
})

describe('the editor', () => {
  test('saves an older report, and then shows its new version', async () => {
    await mount(makeConfig())
    await choose('Feb 3')
    await answer('a.html', '<p>Report A</p>')
    const before = header()
    await edit()
    await save()
    await vi.waitFor(() => expect(editor()).toBeNull())
    await settle()

    expect(posted[0].searchParams.get('timeZero')).toBe(older.timeZero)
    expect(header()).toBe(before!.replace('Version 1', 'Version 1000'))
    expect(await lastBlob().text()).toContain('My edit')
  })

  test('stays open with the text when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await mount(makeConfig())
    await answer('b.html', '<p>Report B</p>')
    await edit()
    const edited = editor()!.textContent
    isSaveFailing = true
    await save()
    await settle()

    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'error', message: expect.stringContaining('not be saved') },
    ])
    expect(editor()!.textContent).toBe(edited)

    // The text is still unsaved, so it can be saved again
    isSaveFailing = false
    await save()
    await vi.waitFor(() => expect(editor()).toBeNull())
    expect(posted).toHaveLength(2)
    expect(await lastBlob().text()).toContain('My edit')
  })

  test.each(['works', 'fails'])(
    'keeps the text of the old version when the refresh %s',
    async (refresh) => {
      vi.spyOn(console, 'error').mockImplementation(() => {})
      await mount(makeConfig(), undefined, true)
      await answer('b.html', '<p>Report B</p>')
      const old = header()!
      await edit()
      if (refresh === 'fails') {
        listRequest.mockRejectedValueOnce(new Error('offline'))
      }
      await save()
      await vi.waitFor(() => expect(header()).toContain('Version 1000'))
      expect(await lastBlob().text()).toContain('My edit')

      await choose(old)
      await answer('b.html', '<p>Report B</p>')
      expect(header()).toBe(old)
      expect(await lastBlob().text()).toBe('<p>Report B</p>')

      document.querySelector<HTMLElement>('[aria-label="Download"]')!.click()
      expect(clickDownloadUrl).toHaveBeenLastCalledWith(
        'blob:product',
        'Bulletin.html',
      )
      await pick(
        document.querySelector<HTMLElement>('[aria-label="Product actions"]')!,
        'Email',
      )
      expect(openEmailClient).toHaveBeenLastCalledWith(
        expect.stringContaining('Bulletin'),
        '<p>Report B</p>',
      )
      await edit('')
      expect(editor()!.textContent).toBe('Report B')
    },
  )

  test('says that it saved when only the list fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await mount(makeConfig())
    await answer('b.html', '<p>Report B</p>')
    await edit()
    listRequest.mockRejectedValueOnce(new Error('offline'))
    await save()
    await vi.waitFor(() => expect(editor()).toBeNull())

    expect(useAlertsStore().alerts).toMatchObject([
      { type: 'error', message: expect.stringContaining('was saved, but') },
    ])
    // The saved version is in the list, with its own text
    expect(header()).toContain('Version 1000')
    expect(await lastBlob().text()).toContain('My edit')

    // The next edit is of the saved text, also after a visit to another report
    await choose('Feb 3')
    await choose('Feb 4')
    await edit('My second ')
    expect(editor()!.textContent).toContain('My edit')
    await save()
    await vi.waitFor(() => expect(postedTexts).toHaveLength(2))
    expect(postedTexts[1]).toContain('My edit')
    expect(postedTexts[1]).toContain('My second')
  })

  test('has the saved text when a newer request overtakes the refresh', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { config } = await mount(makeConfig(), () => {})
    await answer('b.html', '<p>Report B</p>')
    await edit()
    const refreshed = Promise.withResolvers<{ productsMetadata: [] }>()
    listRequest.mockReturnValueOnce(refreshed.promise)
    await save()
    await vi.waitFor(() => expect(listRequest).toHaveBeenCalledTimes(2))
    listRequest.mockRejectedValueOnce(new Error('offline'))
    config.value = makeConfig(14)
    await settle()
    refreshed.resolve({ productsMetadata: [] })
    await vi.waitFor(() => expect(editor()).toBeNull())

    expect(header()).toContain('Version 1000')
    expect(await lastBlob().text()).toContain('My edit')
    await edit('My second ')
    expect(editor()!.textContent).toContain('My edit')
  })

  test('cannot change the text while it is saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await mount(makeConfig())
    await answer('b.html', '<p>Report B</p>')
    await edit()
    const saving = Promise.withResolvers<void>()
    saveAnswer = saving.promise
    isSaveFailing = true
    await save()
    await settle()
    expect(editor()!.getAttribute('contenteditable')).toBe('false')
    expect(
      document.querySelector('[inert]')?.querySelector('button'),
    ).toBeTruthy()

    saving.resolve()
    await settle()
    expect(editor()!.getAttribute('contenteditable')).toBe('true')
    expect(document.querySelector('[inert]')).toBeNull()
  })

  /** Report B is being saved, and the user leaves the editor */
  async function leaveWhileSaving(action: 'close' | 'unmount') {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await mount(makeConfig())
    await answer('b.html', '<p>Report B</p>')
    await edit()
    const saving = Promise.withResolvers<void>()
    saveAnswer = saving.promise
    await save()
    await settle()
    if (action === 'unmount') {
      unmount()
      unmount = () => {}
      return saving
    }
    document.querySelector<HTMLElement>('[aria-label="Close"]')!.click()
    await vi.waitFor(() => expect(button('Leave')).toBeDefined())
    button('Leave')!.click()
    await vi.waitFor(() => expect(editor()).toBeNull())
    return saving
  }

  test('can be closed while saving, and another report can be saved', async () => {
    const saving = await leaveWhileSaving('close')
    // Not a second save of the same report at the same time
    button('Edit')!.click()
    await settle()
    expect(editor()).toBeNull()

    await choose('Feb 3')
    await answer('a.html', '<p>Report A</p>')
    await edit('My second ')
    saveAnswer = undefined
    await save()
    await vi.waitFor(() => expect(editor()).toBeNull())
    expect(postedTexts[1]).toContain('My second')

    // The first save does not close the editor that is open by then
    await edit('My third ')
    saving.resolve()
    await settle()
    expect(editor()!.textContent).toContain('My third')
    expect(editor()!.getAttribute('contenteditable')).toBe('true')
  })

  test.each(['close', 'unmount'] as const)(
    'says which report was not saved after a %s',
    async (action) => {
      const saving = await leaveWhileSaving(action)
      const { alerts } = useAlertsStore()
      isSaveFailing = true
      saving.resolve()
      await settle()

      expect(alerts).toHaveLength(1)
      expect(alerts[0].message).toMatch(
        /^The report Bulletin of .*4.* could not be saved\.$/,
      )
    },
  )

  test('closes without saving', async () => {
    const { root } = await mount(makeConfig())
    await answer('b.html', '<p>Report B</p>')
    await edit()
    root.querySelector<HTMLElement>('[aria-label="Close"]')!.click()
    await vi.waitFor(() => expect(button('Leave')).toBeDefined())
    button('Leave')!.click()
    await vi.waitFor(() => expect(editor()).toBeNull())

    expect(root.querySelector('iframe')).not.toBeNull()
    expect(posted).toEqual([])
  })
})
