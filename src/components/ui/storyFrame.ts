import { defineComponent, h, type Component, type VNode } from 'vue'

export interface FrameProps {
  theme?: 'light' | 'dark'
  density?: 'compact' | 'comfortable' | 'touch'
  /** Without a shape the frame follows data-shape on <html> */
  shape?: 'square' | 'rounded' | 'pill'
  /**
   * Without a preset the frame follows data-preset on <html>. The radii of a
   * preset need a shape on the same element.
   */
  preset?: string
}

/** Props of a story that is shown in a frame, see {@link frame} */
export const frameProps = {
  theme: { type: String, default: 'light' },
  density: { type: String, default: 'compact' },
  shape: { type: String, default: undefined },
}

/**
 * Wraps a story in a theme, density and optionally a shape and preset, so
 * tests can
 * check every combination regardless of the pointer of the browser they run
 * in.
 */
export function frame(
  { theme = 'light', density = 'compact', shape, preset }: FrameProps,
  content: () => VNode | VNode[],
) {
  return h(
    'div',
    {
      'data-theme': theme,
      'data-density': density,
      'data-shape': shape,
      'data-preset': preset,
      'data-testid': 'ui-frame',
      style:
        'padding: 16px; min-height: 320px; background: var(--ui-surface); color: var(--ui-on-surface)',
    },
    content(),
  )
}

/** The combinations every component has a story for, see {@link matrixOf} */
export const matrixCombinations = [
  { theme: 'light', density: 'compact' },
  { theme: 'dark', density: 'compact' },
  { theme: 'light', density: 'touch' },
  { theme: 'dark', density: 'touch' },
] as const satisfies readonly FrameProps[]

/**
 * A story that shows the given framed stories in light and dark, compact and
 * touch, next to each other. Each cell is a labelled region, so tests can
 * find one combination with `getByRole('region', { name: 'dark touch' })`.
 * The stories must pass their theme and density props to {@link frame}.
 */
export function matrixOf(...stories: Component[]) {
  return defineComponent({
    name: 'StoryMatrix',
    setup() {
      return () =>
        h(
          'div',
          {
            'data-testid': 'ui-matrix',
            style:
              'display: grid; gap: 8px; grid-template-columns: repeat(auto-fit, minmax(min(100%, 480px), 1fr))',
          },
          matrixCombinations.map(({ theme, density }) =>
            h(
              'section',
              {
                key: `${theme}-${density}`,
                'aria-label': `${theme} ${density}`,
                'data-matrix': `${theme}-${density}`,
              },
              stories.map((story) => h(story, { theme, density })),
            ),
          ),
        )
    },
  })
}
