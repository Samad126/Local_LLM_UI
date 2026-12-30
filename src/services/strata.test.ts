import { afterEach, describe, expect, it, vi } from 'vitest'
import { backendLabel, displayName, ollama } from './ollama'
import { isStrata, strata } from './strata'

afterEach(() => vi.unstubAllGlobals())

describe('strata', () => {
  it('routes by prefix', () => {
    expect(isStrata('strata:qwen4')).toBe(true)
    expect(isStrata('llamacpp:qwen4')).toBe(false)
    expect(backendLabel('strata:qwen4')).toBe('Strata')
    expect(displayName('strata:qwen4')).toBe('qwen4')
  })

  it('lists models and reads /props through its own proxy path', async () => {
    const fetch = vi.fn(async (url: string) =>
      url.endsWith('/props')
        ? Response.json({ default_generation_settings: { n_ctx: 32768 }, chat_template: 'enable_thinking' })
        : Response.json({ data: [{ id: 'qwen4' }] }),
    )
    vi.stubGlobal('fetch', fetch)
    expect((await strata.models()).map((m) => m.name)).toEqual(['strata:qwen4'])
    const meta = await ollama.show('strata:qwen4')
    expect(meta.contextLength).toBe(32768)
    expect(meta.capabilities).toContain('thinking')
    await ollama.load('strata:qwen4')
    expect(fetch.mock.calls.map((c) => c[0])).toEqual(['/strata/v1/models', '/strata/props'])
  })

  it('has no models when the server is not running', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')))
    expect(await strata.models()).toEqual([])
  })
})
