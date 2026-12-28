import { definePlugin, defineRule } from 'vite-plus/lint/plugins'

// Data is about the time of FEWS, which can differ from the computer, e.g. in
// a replay or training
const message =
  "This is the clock of the computer. For data use the FEWS time: systemTimeAuthority.now() or useNowDefault. A timer, animation or cache age is an exception: say so in an 'oxlint-disable-next-line weboc/no-computer-clock -- why' comment."
const computerClock = [
  // new Date(), also as new globalThis.Date()
  'NewExpression:matches([callee.name="Date"], [callee.property.name="Date"])[arguments.length=0]',
  // Date() without new is the time of now, whatever it is given
  'CallExpression:matches([callee.name="Date"], [callee.property.name="Date"])',
  'MemberExpression:matches([object.name="Date"], [object.property.name="Date"])[property.name="now"]',
  'CallExpression[callee.object.name="DateTime"][callee.property.name=/^(now|local|utc)$/][arguments.length=0]',
  // DateTime.local({ zone }) with options only
  'CallExpression[callee.object.name="DateTime"][callee.property.name=/^(local|utc)$/][arguments.length=1][arguments.0.type="ObjectExpression"]',
]

// Oxlint has no `no-restricted-syntax`, but its plugins can use the selectors
const noComputerClock = defineRule({
  create(context) {
    const report = (node) => context.report({ node, message })
    return Object.fromEntries(
      computerClock.map((selector) => [selector, report]),
    )
  },
})

export default definePlugin({
  meta: { name: 'weboc' },
  rules: { 'no-computer-clock': noComputerClock },
})
