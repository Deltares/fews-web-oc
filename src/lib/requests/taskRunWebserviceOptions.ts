import {
  useHostWebserviceContext,
  type PiWebserviceOptions,
} from '@deltares/fews-web-oc-composables'

import { getRequestHeaders } from './transformRequest'

/**
 * Webservice options for the task run composables.
 *
 * The host webservice context only provides authorization headers. Task run
 * requests must also send the permission excludes header.
 */
export function getTaskRunWebserviceOptions(): PiWebserviceOptions {
  const { getBaseUrl } = useHostWebserviceContext()

  return {
    baseUrl: getBaseUrl(),
    getAuthorizationHeaders: () => getRequestHeaders(),
  }
}
