import { create } from 'zustand'
import type { StrataStatus } from '@shared/strata'
import { isStrata } from '@/services/strata'
import { strataApi } from '@/services/strataApi'
import { useStore } from '@/stores/chatStore'

const POLL_MS = 1500

interface StrataStore {
  status: StrataStatus | null
  refresh: () => Promise<void>
  start: () => Promise<void>
  stop: () => Promise<void>
}

/** Lives outside the Models page so a start is followed through when the user goes back to the chat. */
export const useStrata = create<StrataStore>((set, get) => {
  let timer: ReturnType<typeof setTimeout> | undefined

  const call = async (action: 'status' | 'start' | 'stop') => {
    clearTimeout(timer)
    const before = get().status?.state
    try {
      const status = await strataApi(action)
      set({ status })
      if (status.state === 'running' && before !== 'running') await useStore.getState().discoverModels()
      // Only drops the list entry: a full refresh would also reset the default model.
      if (status.state === 'stopped' && before && before !== 'stopped')
        useStore.setState((s) => ({ models: s.models.filter((m) => !isStrata(m.name)) }))
      if (status.state === 'starting' || status.state === 'stopping') timer = setTimeout(() => call('status'), POLL_MS)
    } catch (e) {
      set({ status: { state: 'stopped', managed: false, error: e instanceof Error ? e.message : String(e) } })
    }
  }

  return { status: null, refresh: () => call('status'), start: () => call('start'), stop: () => call('stop') }
})
