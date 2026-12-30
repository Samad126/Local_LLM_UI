import { afterEach, expect, it, vi } from 'vitest'
import { commandEnv } from './env'
import { runCommand } from './run'

afterEach(() => vi.unstubAllEnvs())

it('drops app-only variables and keeps the rest', () => {
  const env = {
    NODE_ENV: 'production',
    npm_config_local_prefix: '/app',
    npm_lifecycle_event: 'desktop',
    INIT_CWD: '/app',
    ELECTRON_DEV: '1',
    HOME: '/home/u',
    MY_NODE_ENV: 'x',
    PATH: '/app/node_modules/.bin:/usr/bin:/other/node_modules/.bin',
  }
  expect(commandEnv(env, '/app')).toEqual({
    HOME: '/home/u',
    MY_NODE_ENV: 'x',
    PATH: '/usr/bin:/other/node_modules/.bin',
  })
})

it('runs commands without NODE_ENV and npm settings from the app', async () => {
  vi.stubEnv('NODE_ENV', 'production')
  vi.stubEnv('npm_config_local_prefix', '/app')
  const out = await runCommand('echo "[$NODE_ENV][$npm_config_local_prefix]"', '/tmp', new AbortController().signal)
  expect(out).toContain('[][]')
})
