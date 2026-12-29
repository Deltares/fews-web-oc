import {
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { ref } from 'vue'
import { configManager } from '@/services/application-config'

/**
 * For the stories of the message board: answers every request to the FEWS web
 * services with `respond`.
 */
export function mockLogRequests(respond: (url: string) => unknown) {
  const baseUrl = `${window.location.origin}/test-fews`
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: baseUrl })
  provideHostWebserviceContext({
    getBaseUrl: () => baseUrl,
    getAuthorizationHeaders: () => Promise.resolve(new Headers()),
  })
  provideHostRefreshContext({ systemTick: ref<Date>() })
  const originalFetch = window.fetch.bind(window)
  window.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input)
    if (!url.includes('/test-fews/')) return originalFetch(input, init)
    return Promise.resolve(Response.json(respond(url)))
  }) as typeof window.fetch
}
