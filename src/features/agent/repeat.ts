import type { ToolCall } from '@/types'

const WARN_AT = 3
const STOP_AT = 5
/** Longest cycle looked for: A A A, A B A B A B, or A B C A B C A B C. */
const MAX_PERIOD = 3

export const REPEAT_MSG =
  'Not run: you already made this exact call several times in a row and the result will not change. Do something different: read the file to see its real state, or explain what is blocking you.'
export const REPEAT_STOP = 'Stopped: the model kept repeating the same step. Send a message to steer it.'

/** Times the last `p` turns have repeated back to back at the end of `turns`. */
function cycles(turns: string[], p: number): number {
  let same = 0
  for (let i = turns.length - 1; i - p >= 0 && turns[i] === turns[i - p]; i--) same++
  return Math.floor(same / p) + 1
}

/** Tracks one run's tool calls: 'warn' = refuse this turn's calls, 'stop' = end the run. */
export function repeatGuard() {
  const turns: string[] = []
  return (calls: Pick<ToolCall, 'name' | 'args'>[]): 'ok' | 'warn' | 'stop' => {
    turns.push(JSON.stringify(calls.map((c) => [c.name, c.args])))
    let n = 1
    for (let p = 1; p <= MAX_PERIOD; p++) n = Math.max(n, cycles(turns, p))
    return n >= STOP_AT ? 'stop' : n >= WARN_AT ? 'warn' : 'ok'
  }
}
