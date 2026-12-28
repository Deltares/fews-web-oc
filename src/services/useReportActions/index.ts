import {
  type LogDisplayDisseminationAction,
  type LogDisplayLogsActionRequest,
  PiWebserviceProvider,
} from '@deltares/fews-pi-requests'
import { ref } from 'vue'
import { htmlToText } from '@/lib/products/htmlToText'
import { createTransformRequestFn } from '@/lib/requests/transformRequest'
import { configManager } from '@/services/application-config'
import { useLogDisplay } from '@/services/useLogDisplay'

const LOG_DISPLAY_ID = 'email_reports'

function openEmailClient(subject: string, html: string) {
  const body = htmlToText(html)
  globalThis.location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/** What can be done with an HTML report, besides viewing it */
export function useReportActions() {
  const { logDisplay } = useLogDisplay(() => LOG_DISPLAY_ID)
  /** Whether a dissemination action runs */
  const actionIsActive = ref(false)

  async function runDisseminateAction(
    html: string,
    action: LogDisplayDisseminationAction,
  ) {
    const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
    const provider = new PiWebserviceProvider(baseUrl, {
      transformRequestFn: createTransformRequestFn(),
    })
    const request: LogDisplayLogsActionRequest = {
      logDisplayId: LOG_DISPLAY_ID,
      actionId: action.id,
      logMessage: htmlToText(html),
      logLevel: 'INFO',
    }

    try {
      actionIsActive.value = true
      await provider.postLogDisplaysAction(request)
    } catch (error) {
      console.error(
        'Error occurred while executing runDisseminateAction:',
        error,
      )
    } finally {
      actionIsActive.value = false
    }
  }

  return { logDisplay, actionIsActive, openEmailClient, runDisseminateAction }
}
