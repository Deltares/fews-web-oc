// @vitest-environment jsdom
import { beforeEach, describe, expect, test, vi } from 'vite-plus/test'
import { useReportActions } from '@/services/useReportActions'

const postLogDisplaysAction = vi.hoisted(() => vi.fn())

vi.mock('@deltares/fews-pi-requests', () => ({
  PiWebserviceProvider: class {
    postLogDisplaysAction = postLogDisplaysAction
  },
}))
vi.mock('@/services/useLogDisplay', () => ({ useLogDisplay: () => ({}) }))
vi.mock('@/services/application-config', () => ({
  configManager: { get: () => 'https://fews.example.com/' },
}))

const html = '<table><tr><td>Alpha</td><td>1.25</td></tr></table>'
const action = { id: 'send' } as Parameters<
  ReturnType<typeof useReportActions>['runDisseminateAction']
>[1]

describe('useReportActions', () => {
  beforeEach(() => {
    postLogDisplaysAction.mockReset()
    vi.unstubAllGlobals()
  })

  test('sends the text of the report to a log action', async () => {
    const { actionIsActive, runDisseminateAction } = useReportActions()
    const run = runDisseminateAction(html, action)
    expect(actionIsActive.value).toBe(true)
    await run

    expect(actionIsActive.value).toBe(false)
    expect(postLogDisplaysAction).toHaveBeenCalledWith({
      logDisplayId: 'email_reports',
      actionId: 'send',
      logMessage: 'Alpha | 1.25',
      logLevel: 'INFO',
    })
  })

  test('is ready again when the action fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    postLogDisplaysAction.mockRejectedValue(new Error('offline'))
    const { actionIsActive, runDisseminateAction } = useReportActions()
    await runDisseminateAction(html, action)

    expect(actionIsActive.value).toBe(false)
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  test('opens an email with the text of the report', () => {
    const location = { href: '' }
    vi.stubGlobal('location', location)
    useReportActions().openEmailClient('Daily & nightly', html)

    expect(location.href).toBe(
      'mailto:?subject=Daily%20%26%20nightly&body=Alpha%20%7C%201.25',
    )
  })
})
