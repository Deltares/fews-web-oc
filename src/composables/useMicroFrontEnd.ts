import { inject, type InjectionKey } from 'vue'
import {
  isModuleFederationSupported,
  loadRemote,
  unsupportedMicroFrontendMessage,
} from '@weboc/module-federation'
import { i18n } from '@/plugins/i18n'
import type {
  MicroFrontendRegistry,
  MicroFrontendRemote,
} from '@/lib/moduleFederation/types'
export type {
  MicroFrontendRegistry,
  ModuleFederationOptions,
} from '@/lib/moduleFederation/types'

export const MF_REGISTRY_KEY: InjectionKey<MicroFrontendRegistry> =
  Symbol('WebOCMicroFrontEnd')

/** Its message is made when it is read, so it follows the language */
export class MicroFrontendError extends Error {
  constructor(key: string, params: Record<string, string> = {}) {
    super()
    Object.defineProperty(this, 'message', {
      get: () => i18n.global.t(`microFrontend.${key}`, params),
    })
  }
}

export function useMicroFrontEnd() {
  const moduleFederation = inject(MF_REGISTRY_KEY, null)

  const isEnabled = isModuleFederationSupported && moduleFederation !== null

  function microFrontEndConfig() {
    return isEnabled ? (moduleFederation?.config.microFrontEnds ?? []) : []
  }

  function getRemotes(): MicroFrontendRemote[] {
    return isEnabled ? (moduleFederation?.remotes ?? []) : []
  }

  async function loadWebOCRemote(microFrontEndId: string) {
    if (!isModuleFederationSupported) {
      throw new MicroFrontendError('unsupported')
    }
    if (!moduleFederation) {
      throw new MicroFrontendError('notConfigured')
    }

    const frontends = microFrontEndConfig()

    const microFrontEnd = frontends.find((mfe) => mfe.id === microFrontEndId)

    if (!microFrontEnd) {
      throw new MicroFrontendError('notFound', { id: microFrontEndId })
    }

    const entryId = `${microFrontEnd.remoteId}/${microFrontEnd.componentId}`

    let remoteComponent: unknown

    try {
      remoteComponent = await loadRemote(entryId)
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error)

      throw new MicroFrontendError('loadFailedReason', {
        id: microFrontEndId,
        entry: entryId,
        reason,
      })
    }

    if (!remoteComponent) {
      throw new MicroFrontendError('noComponent', {
        id: microFrontEndId,
        entry: entryId,
      })
    }

    if (typeof remoteComponent === 'object' && 'default' in remoteComponent) {
      return remoteComponent.default
    }

    return remoteComponent
  }

  function getMicroFrontEndIcon(microFrontEndId: string): string {
    const frontends = microFrontEndConfig()

    const microFrontEnd = frontends.find((mfe) => mfe.id === microFrontEndId)

    if (!microFrontEnd) {
      throw new Error(`Micro Frontend with ID ${microFrontEndId} not found.`)
    }

    return microFrontEnd.icon
  }

  function getMicroFrontEndId(
    microFrontEndIds: string[],
    display: string,
  ): string {
    const frontends = microFrontEndConfig()

    const microFrontEnd = frontends.find(
      (mfe) => microFrontEndIds.includes(mfe.id) && mfe.display === display,
    )

    if (!microFrontEnd) {
      throw new Error(
        `Micro Frontend with display '${display}' ` +
          'not found in the provided IDs.',
      )
    }

    return microFrontEnd.id
  }

  return {
    isSupported: isModuleFederationSupported,
    unsupportedMicroFrontendMessage,
    isEnabled,
    microFrontEndConfig,
    getRemotes,
    loadWebOCRemote,
    getMicroFrontEndIcon,
    getMicroFrontEndId,
  }
}
