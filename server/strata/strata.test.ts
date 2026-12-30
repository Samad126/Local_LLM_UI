import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { strata } from './index'
import { strataProcess, type StrataProcess } from './process'

let dir: string
let port: number
let proc: StrataProcess

const listen = (s: Server) =>
  new Promise<number>((r) => s.listen(0, '127.0.0.1', () => r((s.address() as AddressInfo).port)))
const script = (body: string) => {
  const f = path.join(dir, 'start.sh')
  writeFileSync(f, `#!/bin/sh\n${body}\n`)
  chmodSync(f, 0o755)
  return f
}
const until = (state: string) =>
  vi.waitFor(async () => expect((await proc.status()).state).toBe(state), { timeout: 5000, interval: 50 })
const serve = () =>
  script(`exec "${process.execPath}" -e "require('http').createServer((q,r)=>r.end('{}')).listen(${port},'127.0.0.1')"`)

beforeEach(async () => {
  dir = mkdtempSync(path.join(tmpdir(), 'strata-test-'))
  const s = createServer()
  port = await listen(s)
  await new Promise((r) => s.close(r))
})
afterEach(() => {
  proc?.killNow()
  rmSync(dir, { recursive: true, force: true })
})

describe('strataProcess', () => {
  it('starts once, becomes ready, and stops', async () => {
    proc = strataProcess(serve(), `http://127.0.0.1:${port}`)
    expect((await proc.status()).state).toBe('stopped')
    const both = await Promise.all([proc.start(), proc.start()])
    expect(both.every((s) => s.managed)).toBe(true)
    await until('running')
    expect((await proc.stop()).state).toBe('stopping')
    await until('stopped')
    expect((await proc.status()).error).toBeUndefined()
  })

  it('reports why a start failed', async () => {
    proc = strataProcess(script('echo "port is in use" >&2; exit 2'), `http://127.0.0.1:${port}`)
    await proc.start()
    await until('stopped')
    expect((await proc.status()).error).toMatch(/exit 2[\s\S]*port is in use/)
  })

  it('never stops or doubles a server started elsewhere', async () => {
    const other = createServer((_q, r) => r.end('{}'))
    const url = `http://127.0.0.1:${await listen(other)}`
    proc = strataProcess(script(`touch "${dir}/ran"`), url)
    expect(await proc.start()).toEqual({ state: 'running', managed: false })
    expect(await proc.stop()).toEqual({ state: 'running', managed: false })
    other.close()
  })

  it('is unavailable without the script', async () => {
    proc = strataProcess(path.join(dir, 'missing.sh'), `http://127.0.0.1:${port}`)
    expect((await proc.start()).state).toBe('unavailable')
  })
})

describe('/api/strata', () => {
  it.each([
    ['no header', 'POST', 'start', {}, 403],
    ['foreign origin', 'POST', 'start', { 'x-agent': '1', origin: 'https://evil.example' }, 403],
    ['GET start', 'GET', 'start', { 'x-agent': '1' }, 405],
    ['unknown action', 'POST', 'run', { 'x-agent': '1' }, 404],
    ['allowed', 'POST', 'start', { 'x-agent': '1' }, 200],
  ])('%s', async (_name, method, action, headers, code) => {
    const start = vi.fn(async () => ({ state: 'starting' as const, managed: true }))
    const plugin = strata(() => ({ start, stop: start, status: start, killNow: () => {} }))
    let mw: any
    ;(plugin.configureServer as any)({ middlewares: { use: (f: unknown) => (mw = f) } })
    const s = createServer((q, r) => mw(q, r, () => r.end()))
    const res = await fetch(`http://127.0.0.1:${await listen(s)}/api/strata/${action}`, {
      method,
      headers: headers as Record<string, string>,
    })
    s.close()
    expect(res.status).toBe(code)
    expect(start).toHaveBeenCalledTimes(code === 200 ? 1 : 0)
  })
})
