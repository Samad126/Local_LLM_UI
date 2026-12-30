import { describe, expect, it } from 'vitest'
import { finalChunk, toOpenAiBody, toOpenAiMessages } from './openaiCompat'

describe('openaiCompat', () => {
  it('links tool results to the preceding tool call', () => {
    const out = toOpenAiMessages([
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: '', tool_calls: [{ function: { name: 'ls', arguments: { p: '.' } } }] },
      { role: 'tool', content: 'a.txt', tool_name: 'ls' },
    ]) as any[]
    expect(out[1].tool_calls[0].id).toBe(out[2].tool_call_id)
    expect(out[1].tool_calls[0].function.arguments).toBe('{"p":"."}')
  })

  it('maps options to OpenAI fields', () => {
    const b = toOpenAiBody(
      { model: 'x:m', messages: [], options: { temperature: 0.2, num_predict: -1, stop: ['END'] } },
      'm',
      false,
    )
    expect(b).toMatchObject({ model: 'm', temperature: 0.2, stop: ['END'] })
    expect(b).not.toHaveProperty('max_tokens')
  })

  it('prefers server timings over wall-clock time', () => {
    const c = finalChunk([], { completion_tokens: 9 }, { predicted_n: 10, predicted_ms: 100, prompt_n: 5 }, 5e9)
    expect(c).toMatchObject({ eval_count: 10, eval_duration: 1e8, prompt_eval_count: 5, total_duration: 5e9 })
    expect(finalChunk([], { completion_tokens: 9 }, undefined, 2e9).eval_duration).toBe(2e9)
  })
})
