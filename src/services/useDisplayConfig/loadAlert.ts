import { useAlertsStore } from '@/stores/alerts'

/** The loaders that say each message, so it goes with the last of them */
const tellers = new Map<string, Set<symbol>>()

/**
 * The alert of one loader about its failed request. A window asks more than
 * once, and there can be more windows: one alert says the same message.
 */
export function useLoadAlert() {
  const alerts = useAlertsStore()
  const teller = Symbol('loader')
  let told: string | undefined

  function withdraw(): void {
    if (told === undefined) return
    const message = told
    told = undefined
    const others = tellers.get(message)
    others?.delete(teller)
    if (others?.size) return
    tellers.delete(message)
    for (const alert of alerts.alerts.filter((a) => a.message === message)) {
      alerts.removeAlert(alert.id)
    }
  }

  /** Also again after the user has closed it */
  function tell(message: string): void {
    if (told !== message) withdraw()
    told = message
    tellers.set(message, (tellers.get(message) ?? new Set()).add(teller))
    if (!alerts.alerts.some((alert) => alert.message === message)) {
      alerts.addAlert({ type: 'error', message })
    }
  }

  return { tell, withdraw }
}
