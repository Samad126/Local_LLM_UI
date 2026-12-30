import { useEffect } from 'react'
import type { StrataState } from '@shared/strata'
import { Button } from '@/components/ui/button'
import { useStrata } from '@/stores/strataStore'

const TEXT: Record<StrataState, string> = {
  unavailable: '',
  stopped: 'Not running. Starting it loads Qwen4 and uses most of the free RAM and VRAM.',
  starting: 'Starting… loading the model usually takes 10 to 40 seconds.',
  running: 'Running. Pick its model in Chat settings.',
  stopping: 'Stopping…',
}

/** Start/Stop for the local Strata server. Hidden when Strata is not installed. */
export function StrataCard() {
  const { status, refresh, start, stop } = useStrata()
  useEffect(() => {
    void refresh()
  }, [refresh])
  if (!status || (status.state === 'unavailable' && !status.error)) return null
  const { state, managed, error } = status
  const external = state === 'running' && !managed

  return (
    <section className="card">
      <h3>Strata</h3>
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">
          {external ? 'Running. It was started outside this app, so stop it where you started it.' : TEXT[state]}
        </span>
        {state === 'stopped' && (
          <Button variant="default" size="sm" onClick={() => void start()}>
            Start
          </Button>
        )}
        {managed && (
          <Button variant="outline" size="sm" disabled={state === 'stopping'} onClick={() => void stop()}>
            Stop
          </Button>
        )}
      </div>
      {error && <div className="banner bad whitespace-pre-wrap">{error}</div>}
    </section>
  )
}
