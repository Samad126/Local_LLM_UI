import type { ModelMeta, ThinkLevel } from '@/types'
import type { ChatRequest } from '@/types/ollama'
import { openAiProvider } from './openaiCompat'

/**
 * llama.cpp's llama-server. It serves the model it was started with (context, GPU layers, KV type and
 * speculative decoding are fixed on its command line), so load/unload are no-ops and num_ctx is ignored.
 */
export const LLAMACPP_PREFIX = 'llamacpp:'

/** llama-server accepts these llama.cpp sampler fields alongside the OpenAI ones. */
const EXTRA_SAMPLERS = [
  'top_k',
  'min_p',
  'typical_p',
  'repeat_penalty',
  'repeat_last_n',
  'presence_penalty',
  'frequency_penalty',
  'mirostat',
  'mirostat_tau',
  'mirostat_eta',
] as const

/** llama.cpp-specific request fields: extra samplers, and thinking via the chat template. */
export function llamaExtras(req: ChatRequest): Record<string, unknown> {
  const o = (req.options ?? {}) as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of EXTRA_SAMPLERS) if (o[k] != null) out[k] = o[k]
  if (typeof req.think === 'string') out.reasoning_effort = req.think
  else if (req.think !== undefined) out.chat_template_kwargs = { enable_thinking: req.think }
  return out
}

const provider = openAiProvider({ prefix: LLAMACPP_PREFIX, label: 'llama.cpp', base: '/llamacpp', body: llamaExtras })

export const isLlamaCpp = provider.is

interface Props {
  default_generation_settings?: { n_ctx?: number }
  modalities?: { vision?: boolean }
  chat_template?: string
  chat_template_caps?: Record<string, unknown>
  model_path?: string
}

const LEVELS: ThinkLevel[] = ['low', 'medium', 'high', 'xhigh']

/** Thinking levels: llama-server lists them; otherwise read the template's own check, e.g. `reasoning_effort not in ('high', 'low')`. */
function thinkLevels(p: Props): ThinkLevel[] | undefined {
  const listed = p.chat_template_caps?.reasoning_effort_levels
  const words = Array.isArray(listed)
    ? listed
    : [...(p.chat_template?.match(/reasoning_effort not in [([]([^)\]]*)/)?.[1] ?? '').matchAll(/['"](\w+)['"]/g)].map(
        (m) => m[1],
      )
  const levels = LEVELS.filter((l) => words.includes(l))
  return levels.length ? levels : undefined
}

/** Capabilities and the server's real context size, from GET /props. */
export function metaFromProps(p: Props): ModelMeta {
  const tmpl = p.chat_template ?? ''
  const caps = ['completion', 'tools']
  if (p.modalities?.vision) caps.push('vision')
  if (/enable_thinking|reasoning_effort|<think>|reasoning_content/.test(tmpl)) caps.push('thinking')
  const nCtx = p.default_generation_settings?.n_ctx
  return {
    capabilities: caps,
    contextLength: nCtx || undefined,
    fixedContext: !!nCtx,
    thinkLevels: thinkLevels(p),
    replayThinking: /reasoning_content/.test(tmpl),
    defaults: nCtx ? { num_ctx: String(nCtx) } : {},
    template: tmpl || undefined,
    details: p.model_path ? { path: p.model_path } : undefined,
  }
}

/** Reads GET /props of the llama-server-compatible server behind the dev proxy at `base`. */
export async function showProps(base: string): Promise<ModelMeta> {
  const res = await fetch(`${base}/props`, { signal: AbortSignal.timeout(2500) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return metaFromProps((await res.json()) as Props)
}

export const llamacpp = { ...provider, show: () => showProps('/llamacpp') }
