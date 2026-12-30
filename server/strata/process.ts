import { spawn, type ChildProcess } from 'node:child_process'
import { existsSync } from 'node:fs'
import type { StrataStatus } from '../../shared/strata'

const LOG_CHARS = 2000
const KILL_AFTER_MS = 20_000

/** Starts and stops one fixed script. Only a process started here can be stopped here. */
export function strataProcess(script: string, url: string) {
  let child: ChildProcess | null = null
  let ready = false
  let stopping = false
  let error: string | undefined
  let log = ''

  const signalGroup = (sig: NodeJS.Signals) => {
    try {
      if (child?.pid) process.kill(-child.pid, sig)
    } catch {
      /* already gone */
    }
  }

  const answers = async () => {
    try {
      return (await fetch(`${url}/v1/models`, { signal: AbortSignal.timeout(1500) })).ok
    } catch {
      return false
    }
  }

  async function status(): Promise<StrataStatus> {
    if (stopping) return { state: 'stopping', managed: true }
    const up = await answers()
    if (child) {
      ready ||= up
      return { state: ready ? 'running' : 'starting', managed: true }
    }
    if (up) return { state: 'running', managed: false }
    return { state: existsSync(script) ? 'stopped' : 'unavailable', managed: false, error }
  }

  async function start(): Promise<StrataStatus> {
    const now = await status()
    // `child` is checked again: two requests can both have seen "stopped" while waiting for the status.
    if (now.state !== 'stopped' || child) return child ? status() : now
    ready = false
    error = undefined
    log = ''
    const p = spawn(script, [], { detached: true, stdio: ['ignore', 'pipe', 'pipe'] })
    child = p
    const add = (b: Buffer) => {
      log = (log + b.toString()).slice(-LOG_CHARS)
    }
    p.stdout.on('data', add)
    p.stderr.on('data', add)
    const ended = (why: string) => {
      if (child !== p) return
      if (!stopping) error = `${why}\n${log.trim()}`.trim()
      child = null
      stopping = false
    }
    p.on('error', (e) => ended(`Could not start Strata: ${e.message}`))
    p.on('close', (code) => ended(`Strata stopped by itself (exit ${code}).`))
    return { state: 'starting', managed: true }
  }

  async function stop(): Promise<StrataStatus> {
    const p = child
    if (p && !stopping) {
      stopping = true
      // The server shuts its engine down itself; the whole group is only killed if that hangs.
      p.kill('SIGTERM')
      const t = setTimeout(() => signalGroup('SIGKILL'), KILL_AFTER_MS)
      p.on('close', () => clearTimeout(t))
    }
    return status()
  }

  return { status, start, stop, killNow: () => signalGroup('SIGTERM') }
}

export type StrataProcess = ReturnType<typeof strataProcess>
