// @vitest-environment jsdom
import { adjustMarkColor } from '@deltares/fews-web-oc-charts'
import { afterEach, describe, expect, it } from 'vitest'
import {
  adjustTableHeaderColor,
  resolveChartColorContext,
} from './adjustHeaderColor'

describe('adjustHeaderColor', () => {
  afterEach(() => {
    document.documentElement.style.removeProperty('--canvas-fill')
    document.documentElement.style.removeProperty('--fews-chart-background')
    document.documentElement.style.removeProperty(
      '--fews-chart-tooltip-background',
    )
  })

  it('adjusts low-contrast series colours to match adjustMarkColor', () => {
    const context = {
      theme: 'dark' as const,
      background: 'rgb(54, 54, 54)',
      colorContrast: 'auto' as const,
    }
    const adjusted = adjustTableHeaderColor('#000080', context)
    expect(adjusted).toBe(adjustMarkColor('#000080', context))
    expect(adjusted).not.toBe('#000080')
  })

  it('keeps the original colour unchanged when colorContrast is none', () => {
    expect(
      adjustTableHeaderColor('#000080', {
        theme: 'dark',
        background: 'rgb(54, 54, 54)',
        colorContrast: 'none',
      }),
    ).toBe('#000080')
    expect(
      adjustTableHeaderColor(undefined, {
        theme: 'dark',
        background: '',
        colorContrast: 'auto',
      }),
    ).toBeUndefined()
  })

  it.each([
    'var(--series-color)',
    'currentColor',
    'light-dark(#000, #fff)',
    'CanvasText',
    'not-a-color',
  ])('keeps the original colour when adjustMarkColor rejects %s', (color) => {
    const context = {
      theme: 'dark' as const,
      background: 'rgb(54, 54, 54)',
      colorContrast: 'auto' as const,
    }
    expect(adjustTableHeaderColor(color, context, null)).toBe(color)
  })

  it('resolves element-dependent colours against an element before adjusting', () => {
    const host = document.createElement('div')
    host.style.color = '#000080'
    document.body.append(host)
    try {
      const context = {
        theme: 'dark' as const,
        background: 'rgb(54, 54, 54)',
        colorContrast: 'auto' as const,
      }
      expect(adjustTableHeaderColor('currentColor', context, host)).toBe(
        adjustMarkColor('rgb(0, 0, 128)', context),
      )
      expect(
        adjustTableHeaderColor('var(--missing-series-color)', context, host),
      ).toBe('var(--missing-series-color)')
    } finally {
      host.remove()
    }
  })

  it('reads chart background and tooltip background CSS tokens from the element', () => {
    const host = document.createElement('div')
    host.style.setProperty('--canvas-fill', 'rgb(54, 54, 54)')
    host.style.setProperty('--fews-chart-tooltip-background', '#111111')
    document.body.append(host)
    try {
      expect(resolveChartColorContext('dark', 'auto', host)).toEqual({
        theme: 'dark',
        background: 'rgb(54, 54, 54)',
        tooltipBackground: '#111111',
        colorContrast: 'auto',
      })

      host.style.setProperty('--fews-chart-background', '#222222')
      expect(resolveChartColorContext('dark', 'auto', host)).toEqual({
        theme: 'dark',
        background: '#222222',
        tooltipBackground: '#111111',
        colorContrast: 'auto',
      })
    } finally {
      host.remove()
    }
  })

  it('leaves background empty and tooltipBackground undefined when tokens are unset', () => {
    const host = document.createElement('div')
    document.body.append(host)
    try {
      expect(resolveChartColorContext('light', 'auto', host)).toEqual({
        theme: 'light',
        background: '',
        tooltipBackground: undefined,
        colorContrast: 'auto',
      })
    } finally {
      host.remove()
    }
  })
})
