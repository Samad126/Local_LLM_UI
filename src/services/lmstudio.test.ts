import { describe, expect, it } from 'vitest'
import { isLmStudio, lmId } from './lmstudio'

describe('lmstudio', () => {
  it('detects and strips the prefix', () => {
    expect(isLmStudio('lmstudio:qwen/qwen3')).toBe(true)
    expect(isLmStudio('llama3')).toBe(false)
    expect(lmId('lmstudio:qwen/qwen3')).toBe('qwen/qwen3')
  })
})
