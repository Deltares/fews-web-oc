/** Widths in px of what competes for the map toolbar. */
export interface MapToolbarWidths {
  available: number
  layerControls: number
  /** With the measure tools expanded, so starting to measure moves nothing */
  tools: number
  label: number
  creditsText: number
  creditsButton: number
}

export interface MapToolbarLayout {
  tools: boolean
  label: boolean
  credits: 'text' | 'button'
}

/**
 * When space runs out the credits collapse to a button first, then the measure
 * button loses its label, then the tools go back to the map.
 */
export function getMapToolbarLayout(w: MapToolbarWidths): MapToolbarLayout {
  const free = w.available - w.layerControls
  const tools = w.tools > 0 && free >= w.tools + w.creditsButton

  if (!tools) {
    const credits = free >= w.creditsText ? 'text' : 'button'
    return { tools, label: false, credits }
  }
  if (free >= w.tools + w.label + w.creditsText) {
    return { tools, label: true, credits: 'text' }
  }
  const label = free >= w.tools + w.label + w.creditsButton
  return { tools, label, credits: 'button' }
}
