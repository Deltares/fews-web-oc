import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test'
import { setDisplayTimeZone, SYSTEM_TIME_ZONE } from '@/lib/date/timeZone'
import de from '@/locales/de.json'
import en from '@/locales/en.json'
import { getLegendRun, getRunLine, getRunPlate } from './noticeText'
import type { RunNotice } from './shownRun'

function translate(messages: object) {
  return (key: string, named: Record<string, unknown> = {}) => {
    const message = key
      .split('.')
      .reduce<any>((node, part) => node[part], messages) as string
    return message.replace(/\{(\w+)\}/g, (_, name) => String(named[name]))
  }
}

const context = {
  now: new Date('2026-12-28T22:00:00Z'),
  locale: 'en-GB',
  t: translate(en),
}
const notice: RunNotice = {
  kind: 'nonCurrent',
  isWarning: true,
  timeZero: new Date('2026-12-28T00:00:00Z'),
  workflow: 'Reach model',
}
const whole = (line: ReturnType<typeof getLegendRun>) =>
  line && `${line.flag ?? ''}${line.text}`
const steps = (of: RunNotice) => getRunLine(of, context).map(whole)

describe('texts of a run', () => {
  beforeEach(() => setDisplayTimeZone('UTC'))
  afterEach(() => setDisplayTimeZone(SYSTEM_TIME_ZONE))

  it('keeps the word in every step of the line, with less and less', () => {
    expect(steps(notice)).toEqual([
      'Non-current · T0 28 Dec 00:00 · 22 h old',
      'Non-current · T0 28 Dec 00:00',
      'Non-current · 28 Dec 00:00',
      'Old run 00:00',
      'Old run',
    ])
    expect(getRunLine(notice, context).every((line) => line.isWarning)).toBe(
      true,
    )
  })

  it('has the name of a what-if where there is room', () => {
    const whatIf = { ...notice, kind: 'whatIf' as const, name: 'Spill' }
    expect(steps(whatIf)).toEqual([
      'What-if · Spill · T0 28 Dec 00:00 · 22 h old',
      'What-if · Spill · T0 28 Dec 00:00',
      'What-if · T0 28 Dec 00:00',
      'What-if · 28 Dec 00:00',
      'What-if 00:00',
      'What-if',
    ])
  })

  it('gives only T0 and age without a status', () => {
    const unknown = { ...notice, kind: undefined, isWarning: false }
    expect(steps(unknown)).toEqual([
      'T0 28 Dec 00:00 · 22 h old',
      'T0 28 Dec 00:00',
    ])
    expect(getLegendRun(unknown, context)).toBeUndefined()
    expect(getRunPlate(unknown, context, undefined)).toBeUndefined()
  })

  it('leaves out the age of a T0 that is to come', () => {
    const ahead = { ...notice, timeZero: new Date('2026-12-29T00:00:00Z') }
    expect(whole(getLegendRun(ahead, context, true))).toBe(
      'Non-current · T0 29 Dec 00:00',
    )
  })

  it('says why there is no picture, in place of the line', () => {
    const noPicture = {
      edge: 'ends' as const,
      time: new Date('2026-12-28T12:00:00Z'),
    }
    expect(steps({ ...notice, noPicture })).toEqual([
      'No picture: this run ends 28 Dec 12:00',
      'No picture · ends 28 Dec 12:00',
      'No picture',
    ])
    const at = new Date('2026-12-28T15:00:00Z')
    expect(getRunPlate({ ...notice, noPicture }, context, at)?.noPicture).toBe(
      'No picture for 28 Dec 15:00: this run ends 28 Dec 12:00',
    )
  })

  it('writes in a time zone of half hours', () => {
    setDisplayTimeZone('Asia/Kolkata')
    expect(whole(getLegendRun(notice, context))).toBe(
      'Non-current · T0 28 Dec 05:30',
    )
  })

  it('has a plate with the workflow, and a shorter text', () => {
    expect(getRunPlate(notice, context, undefined)).toMatchObject({
      flag: 'Not the current run',
      text: ' · Reach model · T0 28 Dec 00:00',
      shortFlag: 'Not current',
      shortText: ' · T0 28 Dec 00:00',
      age: '22 h old',
    })
    const german = { ...context, t: translate(de) }
    expect(getRunPlate(notice, german, undefined)?.flag).toBe(
      'Nicht der aktuelle Lauf',
    )
  })

  it('has no plate where it is no warning', () => {
    const scenario = { ...notice, kind: 'whatIf' as const, isWarning: false }
    expect(getRunPlate(scenario, context, undefined)).toBeUndefined()
    expect(getLegendRun(scenario, context)?.isWarning).toBe(false)
  })
})
