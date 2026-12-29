// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vite-plus/test'
import { effectScope, nextTick, type EffectScope } from 'vue'

import { configManager } from '@/services/application-config'
import { authenticationManager } from '@/services/authentication/AuthenticationManager'
import { useKeptForSession } from '.'

let server = 'https://one.test/rest'
let user: { profile: { sub: string } } | null
let loaded: ((next: typeof user) => void)[]
let unloaded: (() => void)[]
let scopes: EffectScope[]

const read = (stored: unknown) => (Array.isArray(stored) ? stored : [])

/** As after a reload of the tab */
async function open() {
  const scope = effectScope()
  scopes.push(scope)
  const kept = scope.run(() => useKeptForSession<string[]>('list', read))!
  await vi.waitFor(() => Promise.resolve())
  await nextTick()
  return kept
}

function useSignIn() {
  authenticationManager.userManager = {
    getUser: () => Promise.resolve(user),
    events: {
      addUserLoaded: (callback: (typeof loaded)[0]) => loaded.push(callback),
      addUserUnloaded: (callback: () => void) => unloaded.push(callback),
      removeUserLoaded: () => {},
      removeUserUnloaded: () => {},
    },
  } as never
}

beforeEach(() => {
  server = 'https://one.test/rest'
  user = { profile: { sub: 'alice' } }
  loaded = []
  unloaded = []
  scopes = []
  vi.spyOn(configManager, 'get').mockImplementation(() => server as never)
})
afterEach(() => {
  scopes.forEach((scope) => scope.stop())
  authenticationManager.userManager = undefined as never
  authenticationManager.isSessionExpired = false
  sessionStorage.clear()
  vi.restoreAllMocks()
})

test('stays after a reload, also without a sign-in', async () => {
  const { value, isReady } = await open()
  expect(isReady.value).toBe(true)
  value.value = ['a']
  await nextTick()
  expect((await open()).value.value).toEqual(['a'])
})

test('another server has a list of its own', async () => {
  const { value } = await open()
  value.value = ['a']
  await nextTick()
  server = 'https://two.test/rest'
  expect((await open()).value.value).toEqual([])
  server = 'https://one.test/rest'
  expect((await open()).value.value).toEqual(['a'])
})

test('another user does not get it', async () => {
  useSignIn()
  const { value } = await open()
  value.value = ['a']
  await nextTick()
  expect((await open()).value.value).toEqual(['a'])
  user = { profile: { sub: 'bob' } }
  expect((await open()).value.value).toEqual([])
})

test('is gone after a sign-out, also for the same user', async () => {
  useSignIn()
  const { value, isReady } = await open()
  value.value = ['a']
  await nextTick()
  unloaded.forEach((callback) => callback())
  await nextTick()
  expect(isReady.value).toBe(false)
  expect(value.value).toEqual([])
  expect(sessionStorage).toHaveLength(0)
  loaded.forEach((callback) => callback(user))
  expect(isReady.value).toBe(true)
  expect(value.value).toEqual([])
})

test('a new token of the same user changes nothing', async () => {
  useSignIn()
  const { value } = await open()
  value.value = ['a']
  loaded.forEach((callback) => callback(user))
  expect(value.value).toEqual(['a'])
})

test('waits for the user', async () => {
  useSignIn()
  user = null
  const { isReady } = await open()
  expect(isReady.value).toBe(false)
})

test('what cannot be read is nothing', async () => {
  await open().then(({ value }) => (value.value = ['a']))
  await nextTick()
  sessionStorage.setItem(sessionStorage.key(0)!, '{')
  expect((await open()).value.value).toEqual([])
})

test('waits for the same user when the session expires', async () => {
  useSignIn()
  const { value } = await open()
  value.value = ['a']
  await nextTick()
  authenticationManager.isSessionExpired = true
  unloaded.forEach((callback) => callback())
  await nextTick()
  expect(value.value).toEqual([])
  expect((await open()).value.value).toEqual(['a'])

  user = { profile: { sub: 'bob' } }
  expect((await open()).value.value).toEqual([])
  await nextTick()
  expect(sessionStorage.getItem(sessionStorage.key(0)!)).not.toContain('"a"')
})
