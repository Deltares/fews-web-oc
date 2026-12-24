import {
  usePiTopologyThresholds,
  type UsePiTopologyThresholdsOptions,
  type UsePiTopologyThresholdsReturn,
} from '@deltares/fews-web-oc-composables'

/** `usePiTopologyThresholds` with the WebOC refresh policies. */
export function useTopologyThresholds(
  filter: UsePiTopologyThresholdsOptions['filter'],
): UsePiTopologyThresholdsReturn {
  return usePiTopologyThresholds({
    filter,
    // No `onInterval`: the system tick already sets the pace
    refresh: { policies: ['onSystemTick', 'onVisibilityResume', 'manual'] },
  })
}
