import { createApp, ref } from 'vue'
import { configureUi } from '@deltares/fews-web-oc-ui'
import '@mdi/font/css/materialdesignicons.css'
import '@deltares/fews-web-oc-ui/style.css'
import './page.css'
import Demo from './Demo.vue'

const query = new URLSearchParams(location.search)
document.documentElement.dataset.theme = query.get('theme') ?? 'light'

// No vue-i18n, no router, no Tailwind and no Vuetify
const locale = ref(query.get('locale') ?? 'en')
configureUi({ locale, timeZone: 'UTC' })

createApp(Demo).mount('#app')
