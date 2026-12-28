/**
 * What the components need from the app they are in: its language, texts,
 * time zone, density and icons. The components import no app code; the app
 * passes it in with `configureUi` (the WebOC does so in src/plugins/ui.ts).
 * Everything has a default, so they also work without it.
 *
 * There is one configuration per copy of this module. The WebOC shares the
 * module with its micro frontends (@deltares/fews-web-oc-ui, a Module
 * Federation singleton), so their components follow the WebOC.
 */
import {
  computed,
  shallowReactive,
  toValue,
  type ComputedRef,
  type MaybeRefOrGetter,
} from 'vue'
import { useInputModality } from '@/services/useBreakpoints'
import { uiMessages, type UiMessageKey, type UiMessages } from './messages'

export type { UiMessageKey, UiMessages } from './messages'

export type UiMessageParams = Record<string, string | number>

export interface UiConfig {
  /**
   * The locale of texts, dates and numbers, e.g. `en-GB`; by default the
   * `lang` of `<html>`, or else the language of the browser
   */
  locale?: MaybeRefOrGetter<string | undefined>
  /**
   * The app's text for a key, or undefined for the default text of the
   * component. Reactive state it reads is tracked.
   */
  translate?: (
    key: UiMessageKey,
    params?: UiMessageParams,
  ) => string | undefined
  /** Default texts per language code, added to those for `en` and `de` */
  messages?: Record<string, Partial<UiMessages>>
  /** IANA time zone of dates and times; undefined is that of the browser */
  timeZone?: MaybeRefOrGetter<string | undefined>
  /**
   * The current time, for today in calendars; by default the clock of the
   * computer. Reactive state it reads is tracked.
   */
  now?: () => Date
  /**
   * Whether the density is `touch`, which gives date and time fields the
   * native picker; by default from `data-density` on `<html>` (when read),
   * or else whether the pointer is a finger
   */
  touch?: MaybeRefOrGetter<boolean | undefined>
  /** The URL of a `fews:<resource>` icon; without it these icons are empty */
  resourceIconUrl?: (resource: string) => string | undefined
}

const config = shallowReactive<UiConfig>({})

/**
 * Sets the options that are given and keeps the others. Pass refs or getters
 * for values that change. For the app that owns the page: a micro frontend
 * in the WebOC must not call it, the WebOC already did.
 */
export function configureUi(options: UiConfig): void {
  Object.assign(config, options)
}

export function getUiLocale(): string {
  return (
    toValue(config.locale) ||
    globalThis.document?.documentElement.lang ||
    globalThis.navigator?.language ||
    'en'
  )
}

export function getUiTimeZone(): string | undefined {
  return toValue(config.timeZone)
}

export function getUiNow(): Date {
  // oxlint-disable-next-line weboc/no-computer-clock -- without an app that tells the time
  return config.now?.() ?? new Date()
}

export function isUiTouch(): boolean {
  const touch = toValue(config.touch)
  if (touch !== undefined) return touch
  const coarsePointer = useInputModality().coarsePointer.value
  const density = globalThis.document?.documentElement.dataset.density
  return density ? density === 'touch' : coarsePointer
}

export function getResourceIconUrl(resource: string): string | undefined {
  return config.resourceIconUrl?.(resource)
}

function defaultMessage(key: UiMessageKey): string {
  const language = getUiLocale().split(/[-_]/)[0].toLowerCase()
  const builtIn: Record<string, UiMessages | undefined> = uiMessages
  return (
    config.messages?.[language]?.[key] ??
    builtIn[language]?.[key] ??
    uiMessages.en[key]
  )
}

export function translateUi(
  key: UiMessageKey,
  params: UiMessageParams = {},
): string {
  return (
    config.translate?.(key, params) ??
    defaultMessage(key).replace(/\{(\w+)\}/g, (placeholder, name: string) =>
      String(params[name] ?? placeholder),
    )
  )
}

/** The texts and the locale, reactive when used in a template or computed */
export function useUiI18n(): {
  t: typeof translateUi
  locale: ComputedRef<string>
} {
  return { t: translateUi, locale: computed(getUiLocale) }
}
