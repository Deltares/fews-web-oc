import { computed, reactive, type Ref } from 'vue'

type Section = 'Current' | 'Non Current'
export type TaskSectionHeader = { label: Section; expanded: boolean }

export function useTaskSections<T extends { isCurrent: boolean }>(
  tasks: Readonly<Ref<readonly T[]>>,
) {
  const expanded = reactive({ Current: true, 'Non Current': true })
  const currentTasks = computed(() =>
    tasks.value.filter((task) => task.isCurrent),
  )
  const nonCurrentTasks = computed(() =>
    tasks.value.filter((task) => !task.isCurrent),
  )

  const groupedTasks = computed(() => {
    const rows: (T | TaskSectionHeader)[] = []
    function append(label: Section, items: T[]) {
      if (!items.length) return
      rows.push({ label, expanded: expanded[label] })
      if (expanded[label]) rows.push(...items)
    }
    append('Current', currentTasks.value)
    append('Non Current', nonCurrentTasks.value)
    return rows
  })

  function toggleTaskSection(label: Section) {
    expanded[label] = !expanded[label]
  }

  return { currentTasks, groupedTasks, toggleTaskSection }
}
