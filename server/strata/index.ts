import { homedir } from 'node:os'
import path from 'node:path'
import { STRATA_URL } from '../../shared/constants'
import { isLoopbackRequest, middlewarePlugin, sendJson } from '../http'
import { strataProcess, type StrataProcess } from './process'

/** The only program these endpoints can run. It comes from the environment, never from a request. */
const SCRIPT = process.env.STRATA_START || path.join(homedir(), 'Desktop/Projects/Strata/start-qwen4.sh')

/** Kept on globalThis: Vite reloads this module when its config changes, and the running server must not be lost. */
const shared = globalThis as { strataServer?: StrataProcess }

function instance(): StrataProcess {
  if (!shared.strataServer) {
    const s = strataProcess(SCRIPT, STRATA_URL)
    shared.strataServer = s
    // Closing the app frees the RAM and VRAM the model holds.
    process.on('exit', s.killNow)
  }
  return shared.strataServer
}

export const strata = (get: () => StrataProcess = instance) =>
  middlewarePlugin('strata', '/api/strata/', async (req, res) => {
    // Starts a program: like the agent, also require a header that a cross-site form or image request can't set.
    if (!isLoopbackRequest(req) || req.headers['x-agent'] !== '1') return sendJson(res, 403, { error: 'forbidden' })
    const action = new URL(req.url ?? '', 'http://x').pathname.slice('/api/strata/'.length)
    if (action === 'status' && req.method === 'GET') return sendJson(res, 200, await get().status())
    if (action !== 'start' && action !== 'stop') return sendJson(res, 404, { error: 'not found' })
    if (req.method !== 'POST') return sendJson(res, 405, { error: 'POST only' })
    sendJson(res, 200, await get()[action]())
  })
