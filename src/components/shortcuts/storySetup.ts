import { provide } from 'vue'
import {
  createMemoryHistory,
  createRouter,
  routeLocationKey,
  routerKey,
} from 'vue-router'
import { SINGLE_KEY_SHORTCUTS_SETTING } from '@/services/useShortcut'
import { useUserSettingsStore } from '@/stores/userSettings'

/**
 * For stories with shortcuts, in `setup`: provides a router, which the user
 * settings store needs, and sets the "Single key shortcuts" user setting.
 */
export function setupShortcutStory(singleKeyShortcuts: boolean): void {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/', component: { render: () => null } }],
  })
  provide(routerKey, router)
  provide(routeLocationKey, router.currentRoute.value)

  const settings = useUserSettingsStore()
  const setting = settings.get(SINGLE_KEY_SHORTCUTS_SETTING)
  if (setting?.type === 'boolean') {
    settings.add({ ...setting, value: singleKeyShortcuts })
  }
}
