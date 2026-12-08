import { h, type VNode } from 'vue'

export interface FrameProps {
  theme?: 'light' | 'dark'
  density?: 'compact' | 'comfortable' | 'touch'
}

/**
 * Wraps a story in a theme and density, so tests can check every combination
 * regardless of the pointer of the browser they run in.
 */
export function frame(
  { theme = 'light', density = 'compact' }: FrameProps,
  content: () => VNode | VNode[],
) {
  return h(
    'div',
    {
      'data-theme': theme,
      'data-density': density,
      'data-testid': 'ui-frame',
      style:
        'padding: 16px; min-height: 320px; background: var(--ui-surface); color: var(--ui-on-surface)',
    },
    content(),
  )
}
