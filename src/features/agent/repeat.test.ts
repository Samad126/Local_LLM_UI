import { expect, it } from 'vitest'
import { repeatGuard } from './repeat'

const run = (steps: string) => {
  const check = repeatGuard()
  return [...steps].map((s) => check([{ name: 'write_file', args: { path: s } }]))
}

it.each([
  ['same call', 'AAAAA', ['ok', 'ok', 'warn', 'warn', 'stop']],
  ['two-step cycle', 'ABABAB', ['ok', 'ok', 'ok', 'ok', 'ok', 'warn']],
  ['two-step cycle that goes on', 'ABABABABAB', 'stop'],
  ['build after different edits', 'BxByBzBwBv', 'ok'],
  ['a repeat that recovers', 'AAAB', ['ok', 'ok', 'warn', 'ok']],
])('%s', (_name, steps, want) => {
  const got = run(steps)
  expect(Array.isArray(want) ? got : got.at(-1)).toEqual(want)
})
