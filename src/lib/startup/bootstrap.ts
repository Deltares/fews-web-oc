import { toRef, type App as VueApp } from 'vue'
import { configManager } from '../../services/application-config/index.js'
import { authenticationManager } from '../../services/authentication/AuthenticationManager.js'
import router from '../../router/index.js'
import {
  i18n,
  setI18nLanguage,
  loadWebResourcesTranslations,
} from '../../plugins/i18n.js'
import { loadApplicationConfig } from './config-loader.js'
import { appendConfiguredHeadLinks } from './resource-links.js'
import {
  handleStartupError,
  runStartupStage,
  StartupError,
} from './startup-error.js'
import moduleFederationPlugin from '@/plugins/moduleFederation'
import { useAlertsStore } from '@/stores/alerts.js'
import {
  provideHostNotifications,
  provideHostRefreshContext,
  provideHostWebserviceContext,
} from '@deltares/fews-web-oc-composables'
import { useSystemTimeStore } from '@/stores/systemTime.js'
import { initializeModuleFederation } from '@weboc/module-federation'
import { useConfigStore } from '@/stores/config.js'
import { loadCustomStyleSheet } from '@/services/useCustomStyleSheet/index.js'
import { getRequestHeaders } from '@/lib/requests/transformRequest'
import { setBranding } from '@/services/useBranding/index.js'

export { loadApplicationConfig } from './config-loader.js'
export {
  appendConfiguredHeadLinks,
  createHeadLink,
  resolveConfiguredResource,
} from './resource-links.js'
export { handleStartupError, logConfigLoadReason } from './startup-error.js'

async function bootstrapApp(app: VueApp<Element>): Promise<void> {
  const data = await runStartupStage(
    'application-config',
    'Load application configuration',
    loadApplicationConfig,
  )
  await runStartupStage(
    'application-config',
    'Apply application configuration',
    () => configManager.update(data),
  )

  if (!configManager.get('VITE_FEWS_WEBSERVICES_URL')) {
    throw new StartupError(
      'Missing required configuration: VITE_FEWS_WEBSERVICES_URL. ' +
        'Set it in app-config.json or the build environment.',
      'application-config',
      'Validate application configuration',
    )
  }

  // Before the login page and the app are shown, see syncBranding in main.ts
  setBranding(configManager.get('VITE_BRANDING'))
  appendConfiguredHeadLinks()

  if (configManager.authenticationIsEnabled) {
    await runStartupStage('authentication', 'Initialize authentication', () =>
      authenticationManager.init(configManager.getUserManagerSettings()),
    )
  }

  if (!configManager.authenticationIsEnabled) {
    const configStore = useConfigStore()
    await configStore.setFewsConfig()
    await loadCustomStyleSheet()
  }

  const locale = configManager.getWithDefault('VITE_I18N_LOCALE', 'en-GB')
  await setI18nLanguage(i18n, locale)
  await loadWebResourcesTranslations(locale)
  app.use(i18n)

  // Provide Webservice context and notifications to remotes
  const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
  provideHostWebserviceContext({
    getBaseUrl: () => baseUrl,

    // Includes the permission excludes header, like WebOC's own requests
    getAuthorizationHeaders: () => getRequestHeaders(),

    maxUrlLength: configManager.get('VITE_FEWS_WEBSERVICES_MAX_URL_LENGTH'),
    explodeQueryParameters: configManager.get(
      'VITE_FEWS_WEBSERVICES_EXPLODE_QUERY_PARAMETERS',
    ),
  })

  const alerts = useAlertsStore()
  provideHostNotifications({
    addAlert: (alert) => alerts.addAlert(alert),
  })

  const systemTimeStore = useSystemTimeStore()
  provideHostRefreshContext({
    systemTick: toRef(systemTimeStore, 'lastSyncAttemptAt'),
  })

  const mfManifestUrl = configManager.get('VITE_FEWS_WEBOC_MF_MANIFEST_URL')
  if (mfManifestUrl) {
    const registry = await runStartupStage(
      'microfrontends',
      'Initialize application modules',
      () =>
        initializeModuleFederation({
          manifestUrl: mfManifestUrl,
          baseUrl,
        }),
    )

    if (registry) app.use(moduleFederationPlugin, registry)
  } else {
    console.info(
      'Module Federation: No manifest URL configured. ' +
        'Micro Frontends are disabled.',
    )
  }

  app.use(router)
  app.mount('#app')
}

export async function runAppBootstrap(app: VueApp<Element>): Promise<void> {
  try {
    await bootstrapApp(app)
  } catch (err) {
    handleStartupError(err)
  }
}
