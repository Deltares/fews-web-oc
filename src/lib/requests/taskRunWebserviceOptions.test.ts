import {
  provideHostWebserviceContext,
  resetHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { getTaskRunWebserviceOptions } from './taskRunWebserviceOptions'

vi.mock('./transformRequest', () => ({
  getRequestHeaders: async () =>
    new Headers({ 'fews-ws-permissions-excludes': 'permission-1' }),
}))

afterEach(() => {
  resetHostWebserviceContext()
})

describe('getTaskRunWebserviceOptions', () => {
  it('uses the host base URL and sends the permission excludes header', async () => {
    provideHostWebserviceContext({
      getBaseUrl: () => 'https://example.test/fewswebservices',
      getAuthorizationHeaders: async () => new Headers(),
    })

    const options = getTaskRunWebserviceOptions()
    const headers = await options.getAuthorizationHeaders?.()

    expect(options.baseUrl).toBe('https://example.test/fewswebservices')
    expect(headers?.get('fews-ws-permissions-excludes')).toBe('permission-1')
  })
})
