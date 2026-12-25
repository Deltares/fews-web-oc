import type { WebOCDashboardItem } from '@deltares/fews-pi-requests'
import { SsdActionResult } from '@deltares/fews-ssd-requests'

export type DashboardActionParams = Pick<SsdActionResult, 'charts' | 'map'>
export interface DashboardActionEventBus {
  trigger: number
  payload: {
    actionId?: string
  } & DashboardActionParams
}

/** Whether the action gives the item, if it is shown, another location or plot */
export function hasActionParamsForItem(
  {
    actionId,
    charts,
    map,
  }: Pick<SsdActionResult, 'actionId' | 'charts' | 'map'>,
  item: WebOCDashboardItem,
): boolean {
  if (actionId && !item.actionIds?.includes(actionId)) return false
  return (
    (item.component === 'charts' && charts !== undefined) ||
    (item.component === 'map' && map !== undefined)
  )
}
