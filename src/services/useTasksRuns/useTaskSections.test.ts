import { ref } from 'vue'
import { expect, test } from 'vite-plus/test'
import { useTaskSections } from './useTaskSections'

test('keeps expansion local to each panel and current tasks available when collapsed', () => {
  const current = { isCurrent: true }
  const previous = { isCurrent: false }
  const tasks = ref([previous, current])
  const panel = useTaskSections(tasks)
  const other = useTaskSections(tasks)
  panel.toggleTaskSection('Current')
  expect(panel.groupedTasks.value).toEqual([
    { label: 'Current', expanded: false },
    { label: 'Non Current', expanded: true },
    previous,
  ])
  expect(panel.currentTasks.value).toEqual([current])
  expect(other.groupedTasks.value).toHaveLength(4)
  tasks.value = [current]
  panel.toggleTaskSection('Current')
  expect(panel.groupedTasks.value).toEqual([
    { label: 'Current', expanded: true },
    current,
  ])
  tasks.value = []
  expect(panel.groupedTasks.value).toEqual([])
})
