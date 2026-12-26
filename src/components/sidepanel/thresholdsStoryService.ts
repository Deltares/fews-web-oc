// For stories only, as their first import: modules of the side panels read the
// address of the web service when they load
import { configManager } from '@/services/application-config'

export const storyServiceUrl = `${window.location.origin}/test-fews`
configManager.update({ VITE_FEWS_WEBSERVICES_URL: storyServiceUrl })
