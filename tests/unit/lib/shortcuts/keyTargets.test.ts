// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import { takesLetters, takesText } from '@/lib/shortcuts/keyTargets'

function element(html: string): Element {
  document.body.innerHTML = html
  return document.querySelector('[data-target]')!
}

describe('takesLetters', () => {
  it.each([
    '<input data-target>',
    '<input type="search" data-target>',
    '<input type="number" data-target>',
    '<textarea data-target></textarea>',
    '<select data-target></select>',
    '<ul role="listbox"><li role="option" data-target></li></ul>',
    '<div role="menu"><button role="menuitem" data-target></button></div>',
    '<div role="menubar"><button data-target></button></div>',
    '<ul role="tree"><li role="treeitem" data-target></li></ul>',
    '<button role="combobox" data-target></button>',
    '<div role="dialog"><button data-target></button></div>',
    '<div role="alertdialog"><button data-target></button></div>',
    '<dialog><button data-target></button></dialog>',
  ])('is true for %s', (html) => {
    expect(takesLetters(element(html))).toBe(true)
  })

  it.each([
    '<button data-target></button>',
    '<a href="#x" data-target></a>',
    '<input type="range" data-target>',
    '<input type="checkbox" data-target>',
    '<table><tr><td tabindex="0" data-target></td></tr></table>',
    '<canvas tabindex="0" data-target></canvas>',
    '<div role="tablist"><button role="tab" data-target></button></div>',
    '<iframe data-target></iframe>',
  ])('is false for %s', (html) => {
    expect(takesLetters(element(html))).toBe(false)
  })

  it('is false without an element', () => {
    expect(takesLetters(null)).toBe(false)
    expect(takesLetters(document.body)).toBe(false)
  })

  it('sees an editable part', () => {
    const editable = element('<div data-target></div>')
    // jsdom does not know contentEditable
    Object.defineProperty(editable, 'isContentEditable', { value: true })
    expect(takesText(editable)).toBe(true)
  })
})
