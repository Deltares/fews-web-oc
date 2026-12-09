import { h, type VNode } from 'vue'

export interface FrameProps {
  theme?: 'light' | 'dark'
  density?: 'compact' | 'comfortable' | 'touch'
  /** Without a shape the frame follows data-shape on <html> */
  shape?: 'square' | 'rounded' | 'pill'
}

/** Props of a story that is shown in a frame, see {@link frame} */
export const frameProps = {
  theme: { type: String, default: 'light' },
  density: { type: String, default: 'compact' },
  shape: { type: String, default: undefined },
}

/**
 * Wraps a story in a theme, density and optionally a shape, so tests can
 * check every combination regardless of the pointer of the browser they run
 * in.
 */
export function frame(
  { theme = 'light', density = 'compact', shape }: FrameProps,
  content: () => VNode | VNode[],
) {
  return h(
    'div',
    {
      'data-theme': theme,
      'data-density': density,
      'data-shape': shape,
      'data-testid': 'ui-frame',
      style:
        'padding: 16px; min-height: 320px; background: var(--ui-surface); color: var(--ui-on-surface)',
    },
    content(),
  )
}
