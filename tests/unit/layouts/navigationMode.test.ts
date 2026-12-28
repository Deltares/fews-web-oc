import { expect, test } from 'vite-plus/test'
import { navigationMode } from '@/layouts/navigationMode'

test.each([
  ['phone', 390, false, false, 'hidden'],
  ['phone in landscape', 844, false, false, 'hidden'],
  ['narrow window with a mouse', 1023, true, false, 'hidden'],
  ['small window with a mouse', 1024, true, false, 'rail'],
  ['tablet in landscape', 1180, false, false, 'hidden'],
  ['desktop', 1280, true, false, 'full'],
  ['desktop, minimal style', 1280, true, true, 'rail'],
  ['large touch screen, minimal style', 1920, false, true, 'full'],
])('%s: %i px', (_name, width, canHover, minimal, expected) => {
  expect(navigationMode(width, { canHover, minimal })).toBe(expected)
})
