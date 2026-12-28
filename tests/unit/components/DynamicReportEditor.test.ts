// @vitest-environment jsdom
import { type Component, createApp, h, nextTick, ref } from 'vue'
import { createI18n } from 'vue-i18n'
import en from '@/locales/en.json'
import { afterEach, describe, expect, it, vi } from 'vite-plus/test'
import DynamicReportContent from '@/components/reports/DynamicReportContent.vue'
import { createDynamicReportStyleSheets } from '@/lib/dynamic-report/styles'

vi.mock('@/services/useDark', () => ({ useDark: () => ref(false) }))
vi.mock('@/lib/dynamic-report/styles', () => ({
  createDynamicReportStyleSheets: vi.fn(async () => ({
    styleSheets: [],
    failedCount: 0,
  })),
  hasDarkRules: () => false,
  setColorScheme: () => {},
}))

class TestStyleSheet {
  replaceSync() {}
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function createReportApp(component: Component) {
  return createApp(component).use(
    createI18n({ legacy: false, locale: 'en', messages: { en } }),
  )
}

/**
 * Stub the browser APIs that jsdom lacks for a report in a shadow root. As
 * jsdom reports Apple as vendor, ProseMirror reads the shadow root selection
 * with Safari's execCommand workaround.
 */
function stubShadowRootApis(): () => void {
  const sheets = new WeakMap<object, CSSStyleSheet[]>()
  const stubs: [object, PropertyKey, PropertyDescriptor][] = [
    [document, 'execCommand', { configurable: true, value: () => false }],
    [
      Range.prototype,
      'getClientRects',
      { configurable: true, value: () => [] },
    ],
    [
      Range.prototype,
      'getBoundingClientRect',
      {
        configurable: true,
        value: () => new DOMRect(),
      },
    ],
    ...[document, ShadowRoot.prototype].map(
      (target): [object, PropertyKey, PropertyDescriptor] => [
        target,
        'adoptedStyleSheets',
        {
          configurable: true,
          get(this: object) {
            return sheets.get(this) ?? []
          },
          set(this: object, value: CSSStyleSheet[]) {
            sheets.set(this, value)
          },
        },
      ],
    ),
  ]
  const previous = stubs.map(([target, key]) =>
    Object.getOwnPropertyDescriptor(target, key),
  )
  stubs.forEach(([target, key, descriptor]) =>
    Object.defineProperty(target, key, descriptor),
  )
  return () =>
    stubs.forEach(([target, key], index) => {
      const descriptor = previous[index]
      if (descriptor) {
        Object.defineProperty(target, key, descriptor)
      } else {
        Reflect.deleteProperty(target, key)
      }
    })
}

// Isolated reports are rendered in a shadow root
function reportRoot(host: HTMLElement): HTMLElement | ShadowRoot {
  const shadowHost = [...host.querySelectorAll('*')].find(
    (element) => element.shadowRoot,
  )
  return shadowHost?.shadowRoot ?? host
}

describe('editable dynamic report content', () => {
  it.each(['isolated', 'weboc'])(
    'focuses the marked block on opening and reopening a %s report',
    async (styling) => {
      vi.stubGlobal('CSSStyleSheet', TestStyleSheet)
      const restoreApis = stubShadowRootApis()
      const report = ref<InstanceType<typeof DynamicReportContent>>()
      const editable = ref(false)
      const saved = ref('')
      const updated = vi.fn((html: string) => {
        saved.value = html
      })
      const host = document.createElement('div')
      document.body.appendChild(host)
      const app = createReportApp({
        render: () =>
          h(DynamicReportContent, {
            html: `<head><meta name="fews-dynamic-report-styling" content="${styling}"></head><body><p data-editor-caret="5">Intro</p><p data-editor-caret="0">Commentary</p></body>`,
            editable: editable.value,
            initialEditorHtml: saved.value,
            onUpdate: updated,
            ref: report,
          }),
      })
      try {
        app.mount(host)
        await vi.waitFor(() =>
          expect(reportRoot(host).textContent).toContain('Commentary'),
        )
        expect(report.value?.editor).toBeUndefined()
        editable.value = true
        await vi.waitFor(
          () => expect(report.value?.editor?.view.hasFocus()).toBe(true),
          { timeout: 5000 },
        )
        const editor = report.value!.editor!
        expect(editor.state.selection.$from.parent.textContent).toBe(
          'Commentary',
        )
        expect(editor.state.selection.$from.parentOffset).toBe(0)
        expect(updated).not.toHaveBeenCalled()
        editor.commands.insertContent('New ')
        expect(saved.value).toContain('data-editor-caret="0"')
        editable.value = false
        await vi.waitFor(() => expect(report.value?.editor).toBeUndefined())
        editable.value = true
        await vi.waitFor(
          () => expect(report.value?.editor?.view.hasFocus()).toBe(true),
          { timeout: 5000 },
        )
        expect(
          report.value!.editor!.state.selection.$from.parent.textContent,
        ).toBe('New Commentary')
        expect(report.value!.editor!.state.selection.$from.parentOffset).toBe(0)
        expect(updated).toHaveBeenCalledTimes(1)
      } finally {
        app.unmount()
        host.remove()
        restoreApis()
      }
    },
  )

  it('does not focus a report without editable text blocks', async () => {
    vi.stubGlobal('CSSStyleSheet', TestStyleSheet)
    const restoreApis = stubShadowRootApis()
    const report = ref<InstanceType<typeof DynamicReportContent>>()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createReportApp({
      render: () =>
        h(DynamicReportContent, {
          html: '<div data-readonly="true"><p data-editor-caret="0">Fixed</p></div>',
          editable: true,
          ref: report,
        }),
    })
    try {
      app.mount(host)
      await vi.waitFor(() => expect(report.value?.editor).toBeDefined())
      await nextTick()
      expect(report.value!.editor!.view.hasFocus()).toBe(false)
    } finally {
      app.unmount()
      host.remove()
      restoreApis()
    }
  })

  it('reports an error when screenshot insertion would change a protected section', async () => {
    vi.stubGlobal('CSSStyleSheet', TestStyleSheet)
    const restoreApis = stubShadowRootApis()
    const report = ref<InstanceType<typeof DynamicReportContent>>()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createReportApp({
      render: () =>
        h(DynamicReportContent, {
          html: '<div data-readonly="true"><p>Fixed</p></div><p>Editable</p>',
          editable: true,
          ref: report,
        }),
    })
    try {
      app.mount(host)
      await vi.waitFor(() => expect(report.value?.editor).toBeDefined())
      report.value!.editor!.commands.selectAll()
      await expect(
        report.value!.insertScreenshot(
          new Blob(['image'], { type: 'image/png' }),
          'Map',
        ),
      ).rejects.toThrow('Could not insert the screenshot in the report')
      expect(report.value!.editor!.getHTML()).not.toContain('<img')
      expect(report.value!.editor!.state.doc.textContent).toBe('FixedEditable')
    } finally {
      app.unmount()
      host.remove()
      restoreApis()
    }
  })

  it('renders input nodes in an editor, emits changes, and resets for a new report', async () => {
    vi.stubGlobal('CSSStyleSheet', TestStyleSheet)
    const restoreApis = stubShadowRootApis()
    const html = ref(
      '<p><span data-input-type="number" data-time-series-index="0" data-time="2026-10-27T06:00:00Z">12.3</span></p>',
    )
    const updated = vi.fn()
    const report = ref<InstanceType<typeof DynamicReportContent>>()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const app = createReportApp({
      render: () =>
        h(DynamicReportContent, {
          html: html.value,
          editable: true,
          onUpdate: updated,
          ref: report,
        }),
    })
    try {
      app.mount(host)
      await vi.waitFor(() =>
        expect(reportRoot(host).querySelector('input')).not.toBeNull(),
      )
      const input = reportRoot(host).querySelector('input')!
      expect(input.value).toBe('12.3')
      input.value = '42'
      input.dispatchEvent(new Event('input', { bubbles: true }))
      await vi.waitFor(() =>
        expect(updated).toHaveBeenLastCalledWith(
          expect.stringContaining('>42</span>'),
        ),
      )

      await report.value!.insertScreenshot(
        new Blob(['screenshot'], { type: 'image/png' }),
        'Selected node',
        'Source data: rainfall. Valid time: 2026-11-13T06:00:00Z (UTC).',
      )
      await report.value!.insertScreenshot(
        new Blob(['second'], { type: 'image/png' }),
        'Second node',
      )
      await vi.waitFor(() =>
        expect(
          reportRoot(host).querySelectorAll(
            'img[data-report-screenshot="true"]',
          ),
        ).toHaveLength(2),
      )
      expect(updated).toHaveBeenLastCalledWith(
        expect.stringContaining('data:image/png;base64,'),
      )

      const saved = updated.mock.lastCall?.[0]
      expect(saved).toContain(
        '<p>Source data: rainfall. Valid time: 2026-11-13T06:00:00Z (UTC).</p>',
      )
      expect(saved).toContain('data-report-screenshot="true"')
      const savedImage = new DOMParser()
        .parseFromString(saved, 'text/html')
        .querySelector('img')!
      expect(savedImage.getAttribute('src')).toBe(
        `data:image/png;base64,${btoa('screenshot')}`,
      )
      expect(savedImage.style.width).toBe('auto')
      expect(savedImage.style.maxWidth).toBe('100%')
      expect(savedImage.style.height).toBe('auto')
      html.value = saved
      await nextTick()
      await vi.waitFor(() =>
        expect(
          reportRoot(host).querySelectorAll(
            'img[data-report-screenshot="true"]',
          ),
        ).toHaveLength(2),
      )

      html.value = '<p>New report</p>'
      await nextTick()
      await vi.waitFor(() =>
        expect(reportRoot(host).textContent).toContain('New report'),
      )
      expect(reportRoot(host).querySelector('input')).toBeNull()
      expect(reportRoot(host).querySelectorAll('img')).toHaveLength(0)

      html.value = `<p>${'<img src="data:image/png;base64,eA==" data-report-screenshot="true">'.repeat(20)}</p>`
      await vi.waitFor(() =>
        expect(
          reportRoot(host).querySelectorAll(
            'img[data-report-screenshot="true"]',
          ),
        ).toHaveLength(20),
      )
      await expect(
        report.value!.insertScreenshot(
          new Blob(['extra'], { type: 'image/png' }),
          'Extra',
        ),
      ).rejects.toThrow('cannot contain more than 20 screenshots')
      expect(
        reportRoot(host).querySelectorAll('img[data-report-screenshot="true"]'),
      ).toHaveLength(20)
    } finally {
      app.unmount()
      host.remove()
      restoreApis()
    }
  })

  it('rejects a screenshot when the report editor is not enabled', async () => {
    vi.stubGlobal('CSSStyleSheet', TestStyleSheet)
    const restoreApis = stubShadowRootApis()
    const report = ref<InstanceType<typeof DynamicReportContent>>()
    const host = document.createElement('div')
    const app = createReportApp({
      render: () => h(DynamicReportContent, { html: '', ref: report }),
    })
    app.mount(host)
    try {
      await vi.waitFor(() =>
        expect(
          reportRoot(host).querySelector('.dynamic-report'),
        ).not.toBeNull(),
      )
      await expect(
        report.value!.insertScreenshot(
          new Blob(['x'], { type: 'image/png' }),
          '',
        ),
      ).rejects.toThrow('The report editor is not ready')
    } finally {
      app.unmount()
      restoreApis()
    }
  })

  it('uses the original report styles when displaying an edited body', async () => {
    vi.stubGlobal('CSSStyleSheet', TestStyleSheet)
    const restoreApis = stubShadowRootApis()
    const host = document.createElement('div')
    const app = createReportApp({
      render: () =>
        h(DynamicReportContent, {
          html: '<p>Edited report</p>',
          styleHtml:
            '<body><style>.report { color: red }</style><p>Original</p></body>',
        }),
    })
    try {
      app.mount(host)
      await vi.waitFor(() =>
        expect(reportRoot(host).textContent).toContain('Edited report'),
      )
      expect(createDynamicReportStyleSheets).toHaveBeenLastCalledWith([
        { type: 'inline', css: '.report { color: red }' },
      ])
    } finally {
      app.unmount()
      restoreApis()
    }
  })
})
