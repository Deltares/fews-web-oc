// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { isEscapeUsedElsewhere } from '@/lib/dashboard/escape'

function press(target: Element, key = 'Escape') {
  let seen: KeyboardEvent | undefined
  const listener = (event: KeyboardEvent) => (seen = event)
  document.addEventListener('keydown', listener)
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  )
  document.removeEventListener('keydown', listener)
  return seen!
}

function add(html: string) {
  document.body.insertAdjacentHTML('beforeend', html)
  return document.body.lastElementChild!
}

afterEach(() => {
  document.body.innerHTML = ''
})

describe('isEscapeUsedElsewhere', () => {
  it('leaves Escape on a button or the page to the page', () => {
    expect(isEscapeUsedElsewhere(press(add('<button>Enlarge</button>')))).toBe(
      false,
    )
    expect(isEscapeUsedElsewhere(press(document.body))).toBe(false)
  })

  it('ignores other keys', () => {
    expect(isEscapeUsedElsewhere(press(document.body, 'Enter'))).toBe(true)
  })

  it('ignores an Escape that is already handled', () => {
    const button = add('<button>Tool</button>')
    button.addEventListener('keydown', (event) => event.preventDefault())
    expect(isEscapeUsedElsewhere(press(button))).toBe(true)
  })

  it.each([
    '<input />',
    '<textarea></textarea>',
    '<select><option>A</option></select>',
    '<div contenteditable="true">Report</div>',
    '<div contenteditable>Report</div>',
  ])('leaves Escape in %s to the field', (html) => {
    expect(isEscapeUsedElsewhere(press(add(html)))).toBe(true)
  })

  it.each([
    '<input type="range" />',
    '<input type="checkbox" />',
    '<input type="radio" />',
    '<input type="button" value="Play" />',
    '<input type="file" />',
  ])('leaves Escape on %s, which is not typed in, to the page', (html) => {
    expect(isEscapeUsedElsewhere(press(add(html)))).toBe(false)
  })

  it.each(['<input type="text" />', '<input type="number" />'])(
    'leaves Escape in %s to the field',
    (html) => {
      expect(isEscapeUsedElsewhere(press(add(html)))).toBe(true)
    },
  )

  it('leaves Escape inside an editor to the editor', () => {
    const editor = add('<div contenteditable="true"><p><b>Bold</b></p></div>')
    expect(isEscapeUsedElsewhere(press(editor.querySelector('b')!))).toBe(true)
  })

  it('does not take text that cannot be edited for an editor', () => {
    const text = add('<div contenteditable="false">Read only</div>')
    expect(isEscapeUsedElsewhere(press(text))).toBe(false)
  })

  it.each([
    '<div role="menu"></div>',
    '<div role="dialog"></div>',
    '<div role="alertdialog"></div>',
    '<dialog open></dialog>',
    '<div class="v-overlay v-overlay--active"></div>',
  ])('leaves Escape to an open %s', (html) => {
    add(html)
    expect(isEscapeUsedElsewhere(press(document.body))).toBe(true)
  })

  it('does not wait for an overlay that is not shown', () => {
    const dialog = add('<div role="dialog"></div>')
    Object.assign(dialog, { checkVisibility: () => false })
    expect(isEscapeUsedElsewhere(press(document.body))).toBe(false)
  })
})
