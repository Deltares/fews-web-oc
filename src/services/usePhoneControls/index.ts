import { computed, type ComputedRef } from 'vue'
import { shortWindowHeight } from '@/components/ui/dialog/fullscreen'
import { breakpoints, useBreakpoints } from '@/services/useBreakpoints'
import { useUserSettingsStore } from '@/stores/userSettings'

/**
 * How the controls of the map are on a phone: one button that opens a sheet,
 * or a row that slides.
 */
export type PhoneControls = 'button' | 'row'

/**
 * Whether the screen is that of a phone, upright or on its side. It is about
 * the screen and not the map: a narrow map next to a chart or in a dashboard
 * is used with a mouse, and keeps its controls. A tablet stays a tablet while
 * its keyboard makes the window low.
 */
export function isPhoneScreen(window: {
  width: number
  height: number
  coarsePointer: boolean
}): boolean {
  if (window.width < breakpoints.md) return true
  return (
    window.coarsePointer &&
    window.width < breakpoints.lg &&
    window.height < shortWindowHeight
  )
}

/** Undefined on a larger screen, where the user setting says nothing */
export function usePhoneControls(): ComputedRef<PhoneControls | undefined> {
  const { width, height, coarsePointer } = useBreakpoints()
  const userSettings = useUserSettingsStore()

  return computed(() => {
    const isPhone = isPhoneScreen({
      width: width.value,
      height: height.value,
      coarsePointer: coarsePointer.value,
    })
    if (!isPhone) return undefined
    const setting = userSettings.get('ui.map.phoneControls')
    return setting?.value === 'row' ? 'row' : 'button'
  })
}
