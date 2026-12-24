import { getRequestHeaders } from '@/lib/requests/transformRequest'
import {
  useHostWebserviceContext,
  usePiTopologyThresholds,
  type UsePiTopologyThresholdsOptions,
  type UsePiTopologyThresholdsReturn,
} from '@deltares/fews-web-oc-composables'

/**
 * `usePiTopologyThresholds` with the WebOC request headers and refresh
 * policies.
 */
export function useTopologyThresholds(
  filter: UsePiTopologyThresholdsOptions['filter'],
): UsePiTopologyThresholdsReturn {
  const webservice = useHostWebserviceContext()

  return usePiTopologyThresholds({
    filter,
    webservice: {
      baseUrl: webservice.getBaseUrl(),
      // The host context only has the authorization headers, the thresholds
      // must also respect the excluded permissions
      getAuthorizationHeaders: () => getRequestHeaders(),
      maxUrlLength: webservice.maxUrlLength,
      explodeQueryParameters: webservice.explodeQueryParameters,
    },
    // No `onInterval`: the system tick already sets the pace
    refresh: { policies: ['onSystemTick', 'onVisibilityResume', 'manual'] },
  })
}
