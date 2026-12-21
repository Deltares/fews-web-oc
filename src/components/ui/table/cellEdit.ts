import {
  createInlineEdit,
  definePrimitive,
  type InlineEditReason,
} from '@ui-sdk/core'
import { createParts } from '@ui-sdk/vue/primitive'

export type CellEditCommitDetails = { reason: InlineEditReason; event?: Event }

type Options = {
  value: (id: string) => string
  commit: (id: string, text: string, details: CellEditCommitDetails) => void
  validate?: (id: string, text: string) => string | undefined
  disabled?: (id: string) => boolean
  onSaveKey?: (id: string, event: KeyboardEvent) => void
}

export const cellEdit = definePrimitive({
  name: 'cell-edit',
  options: {
    value: 'callback',
    commit: 'callback',
    validate: 'callback',
    disabled: 'callback',
    onSaveKey: 'callback',
  },
  state: (_options: Options) => ({
    editing: null as string | null,
    error: null as string | null,
  }),
  api: (context) => {
    const { store, options } = context
    const edit = createInlineEdit(context, {
      key: 'editing',
      value: (id) => options().value(id),
      disabled: (id) => options().disabled?.(id) ?? false,
      commit: (id, text, details) => {
        const error = options().validate?.(id, text)
        if (error) {
          store.set({ error })
          return false
        }
        options().commit(id, text, details)
        store.set({ error: null })
        return true
      },
    })
    return {
      edit,
      errorId: `${context.id}-error`,
      inputKeydown(event: KeyboardEvent) {
        const id = store.get().editing
        if (edit.inputKeydown(event) && id && event.key !== 'Escape') {
          options().onSaveKey?.(id, event)
        }
      },
      clearError: () => {
        if (store.get().error) store.set({ error: null })
      },
    }
  },
  slots: (slot) => ({
    input: slot({
      attrs: (state, { api }) => ({
        type: 'text',
        'aria-invalid': state.error ? 'true' : undefined,
        'aria-describedby': state.error ? api.errorId : undefined,
      }),
      on: {
        keydown: (event, { api }) => api.inputKeydown(event),
        input: (_event, { api }) => api.clearError(),
        focusout: (event, { api }) =>
          api.edit.end('focus-out', event) || api.edit.cancel(),
      },
      bind: (el, { api }) => {
        api.clearError()
        return api.edit.bindInput(el as HTMLInputElement)
      },
    }),
    error: slot({
      attrs: (_state, { api }) => ({ id: api.errorId, role: 'alert' }),
    }),
  }),
})

export const { Input: CellEditInput, Error: CellEditError } = createParts(
  cellEdit,
  { input: 'input', error: 'span' },
)
