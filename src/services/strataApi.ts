import type { StrataStatus } from '@shared/strata'

/** Starts, stops and checks the Strata server through the local backend. */
export async function strataApi(action: 'status' | 'start' | 'stop'): Promise<StrataStatus> {
  const r = await fetch('/api/strata/' + action, {
    method: action === 'status' ? 'GET' : 'POST',
    headers: { 'X-Agent': '1' },
  })
  const d = await r.json()
  if (!r.ok) throw new Error(d.error ?? `HTTP ${r.status}`)
  return d
}
