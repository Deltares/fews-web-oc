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
    expect(getRunPlate(unknown, context)).toBeUndefined()
  })

  it('leaves out the age of a T0 that is to come', () => {
    const ahead = { ...notice, timeZero: new Date('2026-12-29T00:00:00Z') }
    expect(whole(getLegendRun(ahead, context, true))).toBe(
      'Non-current · T0 29 Dec 00:00',
    )
  })

  it('has the date in the shortest step on another day', () => {
    const yesterday = { ...notice, timeZero: new Date('2026-12-27T00:00:00Z') }
    expect(steps(yesterday)).toContain('Old run 27 Dec 00:00')
  })

  it('says that the time is outside the run, in place of the line', () => {
    const outside = {
      edge: 'ends' as const,
      time: new Date('2026-12-28T12:00:00Z'),
    }
    expect(steps({ ...notice, outside })).toEqual([
      'Outside this run: it ends 28 Dec 12:00',
      'Outside run · ends 28 Dec 12:00',
      'Outside run',
    ])
    expect(getRunPlate({ ...notice, outside }, context)?.outside).toEqual({
      text: 'Outside this run: it ends 28 Dec 12:00',
      shortText: 'Run ends 28 Dec 12:00',
    })
    const german = { ...context, t: translate(de) }
    const starts = { ...outside, edge: 'starts' as const }
    expect(
      getRunPlate({ ...notice, outside: starts }, german)?.outside,
    ).toEqual({
      text: 'Außerhalb dieses Laufs: er beginnt 28 Dec 12:00',
      shortText: 'Lauf ab 28 Dec 12:00',
    })
  })

  it('writes in a time zone of half hours', () => {
    setDisplayTimeZone('Asia/Kolkata')
    expect(whole(getLegendRun(notice, context))).toBe(
      'Non-current · T0 28 Dec 05:30',
    )
  })

  it('has a plate with the workflow, and what is said of it', () => {
    expect(getRunPlate(notice, context)).toMatchObject({
      flag: 'Not the current run',
      shortFlag: 'Not current',
      name: 'Reach model',
      t0: ' · T0 28 Dec 00:00',
      age: '22 h old',
      spoken: 'Not the current run · Reach model · T0 28 Dec 00:00',
    })
    const german = { ...context, t: translate(de) }
    expect(getRunPlate(notice, german)?.flag).toBe('Nicht der aktuelle Lauf')
  })

  it('keeps the whole of a long name in the plate', () => {
    const workflow = 'Expected precipitation of the made-up upper basin model'
    expect(getRunPlate({ ...notice, workflow }, context)?.name).toBe(workflow)
  })

  it('has no plate where it is no warning', () => {
    const scenario = { ...notice, kind: 'whatIf' as const, isWarning: false }
    expect(getRunPlate(scenario, context)).toBeUndefined()
    expect(getLegendRun(scenario, context)?.isWarning).toBe(false)
  })
})
