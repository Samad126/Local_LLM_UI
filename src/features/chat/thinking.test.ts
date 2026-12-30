import { describe, expect, it } from 'vitest'
import { compactMessages, toolMessages } from '@/features/agent/compact'
import { metaFromProps } from '@/services/llamacpp'
import { toOpenAiMessages } from '@/services/openaiCompat'
import type { Message } from '@/types'
import { buildMessages, thinkValue } from './buildRequest'

const QWEN4 = `{%- if reasoning_effort is not none and reasoning_effort not in ('xhigh', 'high', 'low', 'off') -%}
{%- elif 'reasoning_content' in message -%}{{ enable_thinking }}`
const qwen4 = metaFromProps({ chat_template: QWEN4 })
const msg = (m: Partial<Message>): Message => ({ id: 'x', role: 'assistant', content: '', createdAt: 0, ...m })

describe('thinking levels', () => {
  it('come from the template or from llama-server', () => {
    expect(qwen4.thinkLevels).toEqual(['low', 'high', 'xhigh'])
    expect(
      metaFromProps({ chat_template: '', chat_template_caps: { reasoning_effort_levels: ['low', 'medium'] } })
        .thinkLevels,
    ).toEqual(['low', 'medium'])
    expect(metaFromProps({ chat_template: 'enable_thinking' }).thinkLevels).toBeUndefined()
  })

  it.each([
    ['default', undefined],
    ['off', false],
    ['on', true],
    ['low', 'low'],
    ['xhigh', 'xhigh'],
    ['medium', undefined],
  ] as const)('%s -> %s', (mode, want) => expect(thinkValue('strata:q', mode, qwen4.thinkLevels)).toBe(want))
})

describe('earlier reasoning', () => {
  const call = { id: 'c', name: 'read_file', args: { path: 'a' }, status: 'done' as const, result: 'ok' }
  const history = [
    msg({ role: 'user', content: 'hi' }),
    msg({ content: 'a', thinking: 'why a' }),
    msg({ thinking: 'why b', toolCalls: [call] }),
  ]

  it('is sent back when the template renders it', () => {
    const out = toOpenAiMessages(buildMessages(history, '', [], qwen4)) as Record<string, unknown>[]
    expect(out.map((m) => m.reasoning_content)).toEqual([undefined, 'why a', 'why b', undefined])
  })

  it('is left out for other backends', () => {
    const out = buildMessages(history, '', [], { capabilities: ['thinking'], defaults: {} })
    expect(out.some((m) => 'thinking' in m)).toBe(false)
  })

  it('is dropped from old turns when the prompt gets big, but kept for the latest steps', () => {
    const step = (t: string) => toolMessages(msg({ thinking: t, toolCalls: [call] }), true)
    const out = compactMessages([...step('1'), ...step('2'), ...step('3')])
    expect(out.filter((m) => m.role === 'assistant').map((m) => m.thinking)).toEqual([undefined, '2', '3'])
  })
})
