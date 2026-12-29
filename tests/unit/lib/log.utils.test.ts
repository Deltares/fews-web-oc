import { describe, expect, it, vi } from 'vite-plus/test'
import { createI18n } from 'vue-i18n'
import {
  canOpenTaskRunLogs,
  createRouteToken,
  levelToIcon,
  levelToColor,
  levelToTitle,
  logToIcon,
  logToLevel,
  parseLogTextSegments,
} from '@/lib/log/utils'
import { logLevels, type LogLevel, type LogMessage } from '@/lib/log/types'
import en from '@/locales/en.json'
import de from '@/locales/de.json'

describe('log route token helpers', () => {
  describe('createRouteToken', () => {
    it('creates a route token with the provided path', () => {
      expect(createRouteToken('/topology/abc/node/def?tab=log')).toBe(
        '[[route:/topology/abc/node/def?tab=log]]',
      )
    })
  })

  describe('canOpenTaskRunLogs', () => {
    it('returns false when the configured log display only has manual logs', () => {
      expect(
        canOpenTaskRunLogs({
          id: 'log-1',
          name: 'manual-only',
          manualLog: { noteGroupId: 'note-group-1' },
        }),
      ).toBe(false)
    })

    it('returns true when the configured log display has system logs', () => {
      expect(
        canOpenTaskRunLogs({
          id: 'log-1',
          name: 'system-enabled',
          manualLog: { noteGroupId: 'note-group-1' },
          systemLog: { logLevel: 'INFO' },
        }),
      ).toBe(true)
    })
  })

  describe('parseLogTextSegments', () => {
    it('returns a single text segment when no route token exists', () => {
      expect(parseLogTextSegments('Plain message')).toEqual([
        { type: 'text', text: 'Plain message' },
      ])
    })

    it('parses one route token between text segments', () => {
      expect(
        parseLogTextSegments('Check [[route:/topology/1/node/A/log]] now'),
      ).toEqual([
        { type: 'text', text: 'Check ' },
        {
          type: 'route',
          to: '/topology/1/node/A/log',
          label: '/topology/1/node/A/log',
        },
        { type: 'text', text: ' now' },
      ])
    })

    it('parses multiple route tokens in one message', () => {
      expect(
        parseLogTextSegments(
          'Before [[route:/topology/1]] middle [[route:/map/location/X]] after',
        ),
      ).toEqual([
        { type: 'text', text: 'Before ' },
        { type: 'route', to: '/topology/1', label: '/topology/1' },
        { type: 'text', text: ' middle ' },
        { type: 'route', to: '/map/location/X', label: '/map/location/X' },
        { type: 'text', text: ' after' },
      ])
    })

    it('keeps malformed empty route tokens as plain text', () => {
      expect(parseLogTextSegments('Broken [[route:   ]] token')).toEqual([
        { type: 'text', text: 'Broken [[route:   ]] token' },
      ])
    })
  })
})

describe('log levels', () => {
  const log = (type: string, level: string, eventAcknowledged = false) =>
    ({ type, level, eventAcknowledged }) as LogMessage

  it('gives every level an icon of its own', () => {
    expect(new Set(logLevels.map(levelToIcon)).size).toBe(logLevels.length)
  })

  it('shows ERROR of a manual message as CRITICAL', () => {
    expect(logToLevel(log('manual', 'ERROR'))).toBe('CRITICAL')
    expect(logToLevel(log('system', 'ERROR'))).toBe('ERROR')
  })

  it.each(['system', 'manual'])(
    'gives a %s message the icon of its level, outlined once acknowledged',
    (type) => {
      for (const level of logLevels) {
        const shown = logToLevel(log(type, level))
        expect(logToIcon(log(type, level))).toBe(levelToIcon(shown))
        expect(logToIcon(log(type, level, true))).toBe(
          `${levelToIcon(shown)}-outline`,
        )
      }
    },
  )

  it.each(Object.entries({ en, de }))(
    'has a name for every level in %s',
    (_, messages) => {
      const { t } = createI18n({
        legacy: false,
        locale: 'test',
        messages: { test: messages },
      }).global
      for (const level of logLevels) {
        expect(levelToTitle(level, t)).toBe(messages.logDisplay.level[level])
      }
    },
  )

  it.each(['DEBUG', 'FATAL'])(
    'shows %s, which it does not know, under its own name',
    (unknown) => {
      const level = unknown as LogLevel
      const warn = vi.spyOn(console, 'warn')
      const { t } = createI18n({
        legacy: false,
        locale: 'en',
        messages: { en },
      }).global

      expect(levelToTitle(level, t)).toBe(unknown)
      expect(levelToIcon(level)).toBe('mdi-help-circle')
      expect(levelToColor(level)).toBe('muted')
      for (const type of ['system', 'manual']) {
        expect(logToIcon(log(type, level))).toBe('mdi-help-circle')
        expect(logToIcon(log(type, level, true))).toBe(
          'mdi-help-circle-outline',
        )
      }
      expect(warn).not.toHaveBeenCalled()
      // The warning that a translated name would have given
      t(`logDisplay.level.${unknown}`)
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('Not found'))
      warn.mockRestore()
    },
  )
})
