<template>
  <AnalysisChartCard :chart="chart" v-bind="$attrs" @remove="emit('remove')">
    <TaskRunSummary
      v-if="task && !isLoading"
      :task
      :canVisualize="false"
      class="tw:mb-2 tw:mx-3"
    />
    <UiSkeleton
      v-else
      type="list-item-two-line"
      class="tw:h-[70px] tw:rounded-lg"
    />
  </AnalysisChartCard>
</template>

<script setup lang="ts">
import UiSkeleton from '@/components/ui/skeleton/UiSkeleton.vue'
import TaskRunSummary from '@/components/tasks/TaskRunSummary.vue'
import AnalysisChartCard from '@/components/analysis/AnalysisChartCard.vue'
import {
  createNewChartsForFilters,
  type AsyncChart,
  type CollectionEmits,
  type ProductChart,
} from '@/lib/analysis'
import { getTaskRunWebserviceOptions } from '@/lib/requests/taskRunWebserviceOptions'
import { getTaskStatusCategory } from '@/lib/taskruns'
import { configManager } from '@/services/application-config'
import { useTaskRuns } from '@/services/useTaskRuns'
import { usePiTaskRunStatus } from '@deltares/fews-web-oc-composables'
import { computed, ref, watch, watchEffect } from 'vue'
import {
  attributesToObject,
  fetchProductsMetaData,
} from '@/services/useProducts'
import { DataAnalysisDisplayArchiveProduct } from '@deltares/fews-pi-requests'
import { ProductMetaDataType } from '@/services/useProducts/types'
import { uid } from '@/lib/utils/uid'

const TASK_STATUS_REFRESH_INTERVAL = 1000
const TASK_RUN_REFRESH_INTERVAL = 5000
const PRODUCT_META_DATA_REFRESH_INTERVAL = 2000

interface Props {
  chart: AsyncChart
}
const props = defineProps<Props>()

interface Emits extends CollectionEmits {
  remove: []
}
const emit = defineEmits<Emits>()

const isLoading = ref(false)

const { taskRunStatus, pauseRefresh: pauseTaskRunStatusRefresh } =
  usePiTaskRunStatus({
    webservice: getTaskRunWebserviceOptions(),
    filter: () => ({
      taskId: props.chart.taskId,
    }),
    refresh: {
      intervalMs: TASK_STATUS_REFRESH_INTERVAL,
    },
  })

watchEffect(() => {
  if (taskRunStatus.value?.taskRunId?.length) {
    pauseTaskRunStatusRefresh()
  }
})

const taskRunIds = computed(() =>
  taskRunStatus.value?.taskRunId ? [taskRunStatus.value.taskRunId] : [],
)

const baseUrl = configManager.get('VITE_FEWS_WEBSERVICES_URL')
const { taskRuns, pauseRefresh: pauseTaskRunRefresh } = useTaskRuns({
  filter: () =>
    taskRunIds.value.length > 0 ? { taskRunIds: taskRunIds.value } : undefined,
  refresh: {
    intervalMs: TASK_RUN_REFRESH_INTERVAL,
  },
})
const task = computed(() => {
  if (!taskRuns.value?.length) return
  return taskRuns.value?.[0]
})

const category = computed(() => {
  const status = task.value?.status
  if (!status) return

  return getTaskStatusCategory(status)
})

watchEffect(() => {
  if (category.value === 'completed' || category.value === 'failed') {
    pauseTaskRunRefresh()
  }
})

watch(
  category,
  async () => {
    if (category.value === 'completed') {
      const taskRunId = task.value?.taskRunId
      if (!taskRunId) {
        throw new Error('Task run ID is not available')
      }

      const filterId = props.chart.results.filterId
      const archiveProducts = props.chart.results.archiveProducts

      isLoading.value = true
      const filterCharts = filterId
        ? await createNewChartsForFilters(
            [
              {
                taskRunIds: taskRunId,
                filterId,
              },
            ],
            true,
          )
        : []

      const archiveCharts = archiveProducts
        ? await getChartsForTaskRun(
            props.chart.title,
            taskRunId,
            archiveProducts,
          )
        : []
      isLoading.value = false

      if (filterCharts.length || archiveCharts.length) {
        emit('remove')
        // Reverse the order of archiveCharts to maintain the configured order
        archiveCharts.toReversed().forEach((chart) => emit('addChart', chart)) // NOSONAR(S8961) - Sonar does not understand extended interace
        filterCharts.forEach((chart) => emit('addChart', chart)) // NOSONAR(S8961) - Sonar does not understand extended interace
      }
    }
  },
  { immediate: true },
)

async function getChartsForTaskRun(
  chartTitle: string,
  taskRunId: string,
  archiveProducts: DataAnalysisDisplayArchiveProduct[],
): Promise<ProductChart[]> {
  const attributes = [{ key: 'taskRunId', value: taskRunId }]

  const fetchProducts = async () => {
    try {
      return await fetchProductsMetaData(baseUrl, {
        attribute: attributesToObject(attributes),
        forecastCount: 10,
      })
    } catch (error) {
      console.error('Error fetching products metadata:', error)
      return []
    }
  }

  const findArchiveProducts = (products: ProductMetaDataType[]) => {
    return archiveProducts
      .map((archiveProduct) =>
        products.find(
          (product) =>
            archiveProduct.areaId === product.areaId &&
            archiveProduct.sourceId === product.sourceId &&
            archiveProduct.attributes?.every(
              (attr) => product.attributes[attr.key ?? ''] === attr.value,
            ),
        ),
      )
      .filter((product) => product !== undefined)
  }

  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

  const waitForProducts = async (
    matchingProducts: ProductMetaDataType[] = [],
  ): Promise<ProductMetaDataType[]> => {
    if (matchingProducts.length === archiveProducts.length) {
      return matchingProducts
    }

    const newProducts = await fetchProducts()
    const nextMatchingProducts = findArchiveProducts(newProducts)
    if (nextMatchingProducts.length === archiveProducts.length) {
      return nextMatchingProducts
    }

    await wait(PRODUCT_META_DATA_REFRESH_INTERVAL)
    return waitForProducts(nextMatchingProducts)
  }

  const products = await waitForProducts()
  return products.map((product) => {
    const name = product.attributes.name
    return {
      id: uid(),
      type: 'product',
      title: name ?? `Product of ${chartTitle}`,
      product,
    }
  })
}
</script>
