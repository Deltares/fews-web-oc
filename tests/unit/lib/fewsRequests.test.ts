// @vitest-environment jsdom
import { beforeEach, expect, test } from 'vite-plus/test'
import {
  isFewsOnOtherOrigin,
  isFewsRequestWaitingSince,
  isFewsUrl,
  noteFewsRequest,
  forgetFewsRequest,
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
  expect(isFewsRequestWaitingSince(Date.now())).toBe(false)

  noteFewsRequest('/FewsWebServices/wms')
  expect(isFewsRequestWaitingSince(Date.now())).toBe(true)
  expect(isFewsRequestWaitingSince(Date.now() - 60_000)).toBe(false)

  forgetFewsRequest('http://localhost:3000/FewsWebServices/wms')
  expect(isFewsRequestWaitingSince(Date.now())).toBe(false)
})
