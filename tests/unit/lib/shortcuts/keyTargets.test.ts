// @vitest-environment jsdom
import { describe, expect, it } from 'vite-plus/test'
import {
  isTreeOrClosedSelect,
  takesLetters,
  takesText,
} from '@/lib/shortcuts/keyTargets'

function element(html: string): Element {
  document.body.innerHTML = html
  return document.querySelector('[data-target]')!
}

/** Theirs however the focus came: fields, open lists and modal dialogs */
const always = [
  '<input data-target>',
  '<input type="search" data-target>',
  '<input type="number" data-target>',
  '<textarea data-target></textarea>',
  '<ul role="listbox"><li role="option" data-target></li></ul>',
  '<div role="menu"><button role="menuitem" data-target></button></div>',
  '<div role="menubar"><button data-target></button></div>',
  '<button role="combobox" aria-expanded="true" data-target></button>',
  '<div role="listbox"><div role="tree"><div data-target></div></div></div>',
  '<div data-takes-letters><button data-target></button></div>',
  '<div role="dialog" aria-modal="true"><button data-target></button></div>',
  '<div role="dialog" aria-modal="true"><ul role="tree"><li data-target></li></ul></div>',
  '<div role="alertdialog"><button data-target></button></div>',
  '<dialog open><button data-target></button></dialog>',
]

/** Theirs only after they were reached with the keyboard */
const byKeyboard = [
  '<ul role="tree"><li role="treeitem" data-target></li></ul>',
  '<button role="combobox" aria-expanded="false" data-target></button>',
  '<button role="combobox" data-target></button>',
  '<select data-target></select>',
  '<div role="dialog"><ul role="tree"><li data-target></li></ul></div>',
]

const never = [
  '<button data-target></button>',
  '<a href="#x" data-target></a>',
  '<input type="range" data-target>',
  '<input type="checkbox" data-target>',
  '<table><tr><td tabindex="0" data-target></td></tr></table>',
  '<canvas tabindex="0" data-target></canvas>',
  '<div role="tablist"><button role="tab" data-target></button></div>',
  // A dialog that the page does not wait for
  '<div role="dialog"><button data-target></button></div>',
  '<iframe data-target></iframe>',
]

describe('takesLetters', () => {
  it.each(always)('is true for %s', (html) => {
    const target = element(html)
    expect(takesLetters(target)).toBe(true)
    expect(takesLetters(target, { byPointer: true })).toBe(true)
    expect(isTreeOrClosedSelect(target)).toBe(false)
  })

  it.each(byKeyboard)('is true by keyboard only for %s', (html) => {
    const target = element(html)
    expect(takesLetters(target)).toBe(true)
    expect(takesLetters(target, { byPointer: true })).toBe(false)
    expect(isTreeOrClosedSelect(target)).toBe(true)
  })

  it.each(never)('is false for %s', (html) => {
    expect(takesLetters(element(html))).toBe(false)
  })

  it('is false for a select that leaves letters to the page', () => {
    const select = element(
      '<button role="combobox" data-leaves-letters data-target></button>',
    )
    expect(takesLetters(select)).toBe(false)
    // After a click it still finds its items by letters before the page
    expect(isTreeOrClosedSelect(select)).toBe(true)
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
