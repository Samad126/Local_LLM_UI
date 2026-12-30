/** What the local backend reports about the Strata server (GET /api/strata/status). */
export type StrataState = 'unavailable' | 'stopped' | 'starting' | 'running' | 'stopping'

export interface StrataStatus {
  state: StrataState
  /** True when this app started it, so this app may stop it. */
  managed: boolean
  /** Why the last start failed. */
  error?: string
}
