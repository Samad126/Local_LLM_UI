import { useEffect } from 'react'
import { useStore } from '@/stores/chatStore'

/** Re-checks after returning to the app: at once, then again because a large model can take over 30 s to load. */
const CHECK_AFTER_MS = [0, 5000, 10000, 20000, 30000, 45000, 60000, 90000]

/** Finds model servers (LM Studio, llama.cpp, Strata) that were started after the app. */
export function useBackendDiscovery() {
  useEffect(() => {
    let timers: number[] = []
    const stop = () => timers.forEach((t) => window.clearTimeout(t))
    const onFocus = () => {
      stop()
      timers = CHECK_AFTER_MS.map((ms) => window.setTimeout(() => void useStore.getState().discoverModels(), ms))
    }
    window.addEventListener('focus', onFocus)
    return () => {
      stop()
      window.removeEventListener('focus', onFocus)
    }
  }, [])
}
