// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vite-plus/test'
import {
  fewsRequestTimes,
  forgetFewsRequest,
  isFewsOnOtherOrigin,
  isFewsUrl,
  isHeldBackBy,
  noteFewsRequest,
} from '@/lib/requests/fewsRequests'
import { configManager } from '@/services/application-config'

beforeEach(() =>
  configManager.update({ VITE_FEWS_WEBSERVICES_URL: '/FewsWebServices' }),
)

test('knows the addresses of FEWS', () => {
  expect(isFewsUrl('/FewsWebServices/wms?request=GetMap')).toBe(true)
  expect(isFewsUrl('http://localhost:3000/FewsWebServices/rest/v1')).toBe(true)
  expect(isFewsUrl('/FewsWebServicesOther/x')).toBe(false)
  expect(isFewsUrl('https://tiles.example.com/FewsWebServices/1')).toBe(false)
  expect(isFewsOnOtherOrigin()).toBe(false)

  configManager.update({ VITE_FEWS_WEBSERVICES_URL: 'https://fews.example/' })
  expect(isFewsUrl('https://fews.example/wms')).toBe(true)
  expect(isFewsOnOtherOrigin()).toBe(true)
})

test('knows what still waits, but not the request for the time', () => {
  noteFewsRequest('/FewsWebServices/rest/v1/systemtime')
  noteFewsRequest('https://tiles.example.com/1.png')
  expect(fewsRequestTimes()).toEqual([])

  noteFewsRequest('/FewsWebServices/wms')
  expect(fewsRequestTimes()).toHaveLength(1)

  forgetFewsRequest('http://localhost:3000/FewsWebServices/wms')
  expect(fewsRequestTimes()).toEqual([])
})

test('forgets an aborted request, not a later one of the same URL', () => {
  vi.useFakeTimers()
  const forget = noteFewsRequest('/FewsWebServices/wms')
  vi.advanceTimersByTime(10)
  const forgetLater = noteFewsRequest('/FewsWebServices/wms')

  forget()
  expect(fewsRequestTimes()).toHaveLength(1)
  forgetLater()
  expect(fewsRequestTimes()).toEqual([])
  vi.useRealTimers()
})

test.each([
  ['nothing', [], false],
  ['a request of a moment ago', [1], true],
  ['one of 3 minutes ago', [180], false],
  ['as many as fill the connections', [180, 180, 180, 180, 180, 180], true],
  ['as many that are too old', [400, 400, 400, 400, 400, 400], false],
])('can be held back by %s', (_, secondsAgo, expected) => {
  const sentTimes = secondsAgo.map((seconds) => Date.now() - seconds * 1000)
  expect(isHeldBackBy(sentTimes)).toBe(expected)
})
