import { describe, expect, it } from 'vite-plus/test'
import { VueParseError, vueToScript } from '../../../lint/vue-script'

/** The place in the source of `text` in the script */
function placeOf(source: string, text: string) {
  const { code, sourcePosition } = vueToScript(source, 'Test.vue')
  const lines = code.split('\n')
  const scriptLine = lines.findIndex((line) => line.includes(text)) + 1
  // Oxlint counts bytes
  const [before] = lines[scriptLine - 1].split(text)
  const column = Buffer.byteLength(before) + 1
  return { scriptLine, ...sourcePosition(scriptLine, column) }
}

/** The place of `text` in the source itself */
function placeInSource(source: string, text: string) {
  const lines = source.slice(0, source.indexOf(text)).split('\n')
  return {
    scriptLine: lines.length,
    line: lines.length,
    column: lines.at(-1)!.length + 1,
  }
}

describe('vueToScript', () => {
  const source = `<template>
  <div
    v-if="show(1)"
    class="one
      two"
    :class="[
      'three',
      { four: isOn },
    ]"
    @click="save(2)"
  >
    é {{ 'é€😀' + text(3) }} <b v-bind="{ class: 'five' }" :[key(4)]="5" />
  </div>
</template>

<script setup lang="ts">
const six = 'six'
</script>
`

  it.each([
    'show(1)',
    '"one',
    "'three'",
    'four: isOn',
    'save(2)',
    'text(3)',
    "'five'",
    'key(4)',
    "'six'",
  ])('keeps the line and gives the column of %s', (text) => {
    expect(placeOf(source, text)).toEqual(placeInSource(source, text))
  })

  it('gives the place with the line ends of Windows', () => {
    const windows = source.replaceAll('\n', '\r\n')
    expect(placeOf(windows, "'three'")).toEqual(
      placeInSource(windows, "'three'"),
    )
  })

  it('gives the attribute for script that is not in the source', () => {
    const { line, column } = placeOf(source, 'cn(')
    expect({ line, column }).toEqual({ line: 6, column: 5 })
  })

  it('writes the variables of v-for and slots as parameters', () => {
    const { code } = vueToScript(
      `<template>
  <Row :class="item" v-for="(item, i) in items" #cell="{ value }">{{ value }}</Row>
</template>`,
      'Test.vue',
    )
    expect(code.split('\n')[1]).toBe(
      ';((item,i,) => {;<Row class={cn(item)}/>;(items);;(({ value },) => {;(value);});});',
    )
  })

  it.each([
    ['a tag without end', '<template>\n  <div>\n</template>', 2, 3],
    ['a wrong expression', '<template>\n  {{ a b }}\n</template>', 2, 6],
    ['a template in another file', '<template src="a.html" />', 1, 26],
    ['another language', '<template lang="pug">\ndiv\n</template>', 1, 22],
  ])('refuses %s', (_, wrong, line, column) => {
    let error: unknown
    try {
      vueToScript(wrong, 'Test.vue')
    } catch (e) {
      error = e
    }
    expect(error).toBeInstanceOf(VueParseError)
    expect((error as VueParseError).position).toEqual({ line, column })
  })
})
