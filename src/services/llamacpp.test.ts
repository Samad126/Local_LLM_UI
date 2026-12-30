import { describe, expect, it } from 'vitest'
import { isLlamaCpp, llamaExtras, metaFromProps } from './llamacpp'
import { backendLabel, displayName } from './ollama'

describe('llamacpp', () => {
  it('routes by prefix', () => {
    expect(isLlamaCpp('llamacpp:Qwen4-35B-A3B-IQ1_S.gguf')).toBe(true)
    expect(isLlamaCpp('lmstudio:qwen')).toBe(false)
    expect(backendLabel('llamacpp:x')).toBe('llama.cpp')
    expect(backendLabel('llama3')).toBe('Ollama')
    expect(displayName('llamacpp:x.gguf')).toBe('x.gguf')
    expect(displayName('llamacpp:/home/u/models/Qwen-0.8B.gguf')).toBe('Qwen-0.8B.gguf')
    expect(displayName('lmstudio:qwen/qwen3')).toBe('qwen/qwen3')
  })

  it('passes llama.cpp samplers and maps think modes', () => {
    const base = { model: 'llamacpp:m', messages: [] }
    expect(llamaExtras({ ...base, options: { top_k: 40, min_p: 0.05, num_ctx: 4096 } })).toEqual({
      top_k: 40,
      min_p: 0.05,
    })
    expect(llamaExtras({ ...base, think: false })).toEqual({ chat_template_kwargs: { enable_thinking: false } })
    expect(llamaExtras({ ...base, think: 'high' })).toEqual({ reasoning_effort: 'high' })
    expect(llamaExtras(base)).toEqual({})
  })

  it('reads context, vision and thinking from /props', () => {
    const m = metaFromProps({
      default_generation_settings: { n_ctx: 32768 },
      modalities: { vision: true },
      chat_template: '{% if enable_thinking %}<think>{% endif %}',
    })
    expect(m.contextLength).toBe(32768)
    expect(m.defaults.num_ctx).toBe('32768')
    expect(m.capabilities).toEqual(['completion', 'tools', 'vision', 'thinking'])
    expect(metaFromProps({}).capabilities).toEqual(['completion', 'tools'])
  })
})
