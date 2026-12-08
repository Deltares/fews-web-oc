import { createApp } from 'vue'
import App from './App.vue'
import vuetify from './plugins/vuetify.js'
// After Vuetify, so the ui-sdk.dev + Tailwind layers come after its layers
import './styles/ui.css'
import { createPinia } from 'pinia'
import piniaPluginPersistedstate from 'pinia-plugin-persistedstate'
import { defineCustomElements } from '@deltares/fews-ssd-webcomponent/loader'

import { setWorkerCount, setWorkerUrl } from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import 'maplibre-gl/dist/maplibre-gl.css'
import './assets/maplibre-override.css'
import { runAppBootstrap } from './lib/startup/bootstrap.js'
import { syncTheme } from './services/useTheme'
import { syncDensity } from './services/useDensity'
import { syncShape } from './services/useShape'

setWorkerUrl(workerUrl)
// Large location GeoJSON must not monopolize the only map worker.
setWorkerCount(Math.min(4, navigator.hardwareConcurrency))

const pinia = createPinia()
pinia.use(piniaPluginPersistedstate)

const app = createApp(App)

defineCustomElements(globalThis.window)
app.config.compilerOptions.isCustomElement = (tag) =>
  tag === 'schematic-status-display'

app.use(pinia)
app.use(vuetify)
// One theme for <html> (our tokens) and the Vuetify components
syncTheme([vuetify.theme])
// data-density on <html> for the density tokens of src/components/ui
syncDensity()
// data-shape on <html> for the radius tokens, also used by the Vuetify bridge
syncShape()

await runAppBootstrap(app)
