import { inject, provide, ref, type InjectionKey, type Ref } from 'vue'

const ELEVATION_KEY: InjectionKey<Ref<number>> = Symbol('elevation')

export function provideSelectedElevation() {
  const sharedElevation = ref<number>(0)
  provide(ELEVATION_KEY, sharedElevation)
  return sharedElevation
}

export function useSelectedElevation() {
  const fallbackElevation = ref<number>(0)
  return inject(ELEVATION_KEY, fallbackElevation)
}
