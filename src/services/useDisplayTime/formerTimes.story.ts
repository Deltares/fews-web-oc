import {
  createApp,
  defineComponent,
  h,
  onBeforeUnmount,
  ref,
  type App,
} from 'vue'
import { createRouter, RouterView } from 'vue-router'
import { useDisplayTime, useTimeOfAddress } from '.'
import { createTimeHistory } from './formerTimes'

const hour = (hour: number) => new Date(Date.UTC(2026, 11, 25, hour))

/**
 * Two displays in an app of its own, with the history of the browser: the
 * router of the gallery keeps none. Each has buttons for what the slider does.
 */
export const BrowserHistory = defineComponent({
  setup() {
    const host = ref<HTMLElement>()
    let app: App | undefined
    const Display = defineComponent({
      setup() {
        const { selectedDate, doFollowNow, requestedDate } =
          useDisplayTime(true)
        const choose = (date: Date | undefined) => {
          requestedDate.value = undefined
          doFollowNow.value = date === undefined
          selectedDate.value = date
        }
        return () => [
          h('button', { onClick: () => choose(hour(5)) }, 'Choose a time'),
          h('button', { onClick: () => choose(undefined) }, 'Follow now'),
        ]
      },
    })
    function start() {
      const router = createRouter({
        history: createTimeHistory(),
        routes: [{ path: '/:path(.*)*', component: Display }],
      })
      app = createApp({
        setup() {
          useTimeOfAddress()
        },
        render: () => [
          h('button', { onClick: () => router.push('/a') }, 'Go to a'),
          h('button', { onClick: () => router.push('/b') }, 'Go to b'),
          h(
            'output',
            { 'data-testid': 'address' },
            router.currentRoute.value.fullPath,
          ),
          h(RouterView),
        ],
      })
      app.use(router)
      app.mount(host.value!)
    }
    onBeforeUnmount(() => app?.unmount())
    return () =>
      h('div', [
        h('button', { onClick: start }, 'Start'),
        h('div', { ref: host }),
      ])
  },
})
