import { describe, expect, it } from 'vite-plus/test'
import { parseIconName, toCharacterIcon, toResourceIcon } from '@/lib/icons'
import { iconSize } from '@/components/ui/icon/icon'

describe('parseIconName', () => {
  it('parses MDI glyphs', () => {
    expect(parseIconName('mdi-map-marker')).toEqual({
      type: 'mdi',
      glyph: 'mdi-map-marker',
    })
  })

  it('keeps extra MDI classes and trims whitespace', () => {
    expect(parseIconName('  mdi-loading   mdi-spin \n')).toEqual({
      type: 'mdi',
      glyph: 'mdi-loading mdi-spin',
    })
  })

  it('parses resource icons', () => {
    expect(parseIconName('fews:spatial.png')).toEqual({
      type: 'resource',
      resource: 'spatial.png',
    })
    expect(parseIconName(toResourceIcon('folder/my icon.svg'))).toEqual({
      type: 'resource',
      resource: 'folder/my icon.svg',
    })
  })

  it.each([
    undefined,
    null,
    '',
    '   ',
    'fews:',
    'mdi-',
    'map-marker',
    'mdi:close',
    '$close',
    'mdi-close <script>',
  ])('gives none for %j', (name) => {
    expect(parseIconName(name)).toEqual({ type: 'none' })
  })

  it('parses the names of toCharacterIcon', () => {
    expect(parseIconName(toCharacterIcon('Rivers'))).toEqual({
      type: 'mdi',
      glyph: 'mdi-alpha-r',
    })
    expect(parseIconName(toCharacterIcon('7 days', '-box'))).toEqual({
      type: 'mdi',
      glyph: 'mdi-numeric-7-box',
    })
  })
})

describe('iconSize', () => {
  it('follows the density tokens for sm, md and lg', () => {
    expect(iconSize('sm')).toEqual({
      class: 'tw:text-(length:--ui-icon-size-sm)',
    })
    expect(iconSize('md')).toEqual({
      class: 'tw:text-(length:--ui-icon-size)',
    })
    expect(iconSize(undefined)).toEqual(iconSize('md'))
    expect(iconSize('lg')).toEqual({
      class: 'tw:text-(length:--ui-icon-size-lg)',
    })
  })

  it('takes numbers as px and other strings as CSS lengths', () => {
    expect(iconSize(16)).toEqual({ style: { fontSize: '16px' } })
    expect(iconSize('18')).toEqual({ style: { fontSize: '18px' } })
    expect(iconSize('1.5em')).toEqual({ style: { fontSize: '1.5em' } })
    expect(iconSize('1.125rem')).toEqual({ style: { fontSize: '1.125rem' } })
  })

  it('leaves the font size alone for inherit', () => {
    expect(iconSize('inherit')).toEqual({})
  })
})
