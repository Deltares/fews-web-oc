import type { SsdGetCapabilitiesResponse } from '@deltares/fews-ssd-requests'
import { defineStore } from 'pinia'
import { shallowRef } from 'vue'

/** The titles of the schematic status displays, for the title of the page */
export const useSsdPanelTitlesStore = defineStore('ssdPanelTitles', () => {
  const titles = shallowRef<Map<string, string>>(new Map())

  /** Undefined for a panel that is not known, empty for one without a title */
  function byId(panelId: string) {
    return titles.value.get(panelId)
  }

  function setCapabilities({ displayGroups }: SsdGetCapabilitiesResponse) {
    titles.value = new Map(
      displayGroups
        .flatMap(({ displayPanels }) => displayPanels)
        .map(({ name, title }) => [name, title ?? '']),
    )
  }

  return { byId, setCapabilities }
})
