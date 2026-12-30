import type { ChatChunk, ChatRequest, OllamaMessage } from '@/types/ollama'
import type { TagModel } from '@/types'

/** Shared client for OpenAI-compatible local servers (LM Studio, llama.cpp's llama-server). */

export function toOpenAiMessages(msgs: OllamaMessage[]) {
  return msgs.map((m, i) => {
    const reasoning = m.thinking ? { reasoning_content: m.thinking } : {}
    if (m.role === 'assistant' && m.tool_calls?.length) {
      return {
        role: 'assistant',
        content: m.content || null,
        ...reasoning,
        tool_calls: m.tool_calls.map((tc, j) => ({
          id: `call_${i}_${j}`,
          type: 'function',
          function: { name: tc.function.name, arguments: JSON.stringify(tc.function.arguments) },
        })),
      }
    }
    if (m.role === 'tool') {
      // Match the id of the nearest preceding assistant tool call with this name.
      let id = `call_${i}`
      for (let k = i - 1; k >= 0; k--) {
        const calls = msgs[k].tool_calls
        const j = calls?.findIndex((c) => c.function.name === m.tool_name) ?? -1
        if (j >= 0) {
          id = `call_${k}_${j}`
          break
        }
      }
      return { role: 'tool', tool_call_id: id, content: m.content }
    }
    if (m.images?.length) {
      return {
        role: m.role,
        content: [
          { type: 'text', text: m.content },
          ...m.images.map((b) => ({ type: 'image_url', image_url: { url: `data:image/png;base64,${b}` } })),
        ],
      }
    }
    return { role: m.role, content: m.content, ...reasoning }
  })
}

/** The standard OpenAI chat-completions body. `model` is the server-side id (prefix already stripped). */
export function toOpenAiBody(req: ChatRequest, model: string, stream: boolean) {
  const o = req.options ?? {}
  return {
    model,
    messages: toOpenAiMessages(req.messages),
    stream,
    ...(stream ? { stream_options: { include_usage: true } } : {}),
    ...(req.tools?.length ? { tools: req.tools } : {}),
    ...(o.temperature != null ? { temperature: o.temperature } : {}),
    ...(o.top_p != null ? { top_p: o.top_p } : {}),
    ...(o.num_predict != null && o.num_predict > 0 ? { max_tokens: o.num_predict } : {}),
    ...(o.seed != null ? { seed: o.seed } : {}),
    ...(o.stop?.length ? { stop: o.stop } : {}),
    ...(req.format === 'json' ? { response_format: { type: 'json_object' } } : {}),
  }
}

/** Optional server extensions in a streamed chunk (llama-server sends `timings` with the last one). */
interface Timings {
  prompt_n?: number
  prompt_ms?: number
  predicted_n?: number
  predicted_ms?: number
}

export interface OpenAiProvider {
  prefix: string
  label: string
  is: (model: string) => boolean
  id: (model: string) => string
  models: () => Promise<TagModel[]>
  chat: (req: ChatRequest, signal: AbortSignal) => AsyncGenerator<ChatChunk>
  chatOnce: (req: ChatRequest) => Promise<ChatChunk>
}

/**
 * Builds a client for an OpenAI-compatible server behind a dev proxy at `base` (e.g. '/lmstudio').
 * `body` lets a provider add server-specific fields to the standard request.
 */
export function openAiProvider(opts: {
  prefix: string
  label: string
  base: string
  body?: (req: ChatRequest) => Record<string, unknown>
}): OpenAiProvider {
  const { prefix, base } = opts
  const is = (model: string) => model.startsWith(prefix)
  const id = (model: string) => model.slice(prefix.length)
  const build = (req: ChatRequest, stream: boolean) => ({
    ...toOpenAiBody(req, id(req.model), stream),
    ...opts.body?.(req),
  })

  async function post(body: unknown, signal?: AbortSignal) {
    const res = await fetch(`${base}/v1/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    })
    if (!res.ok) throw new Error((await res.text().catch(() => '')) || `HTTP ${res.status}`)
    return res
  }

  return {
    prefix,
    label: opts.label,
    is,
    id,

    /** Resolves to [] when the server isn't running. */
    models: async () => {
      try {
        const res = await fetch(`${base}/v1/models`, { signal: AbortSignal.timeout(2500) })
        if (!res.ok) return []
        const d = (await res.json()) as { data?: { id: string }[] }
        return (d.data ?? [])
          .filter((m) => !/embed/i.test(m.id))
          .map((m) => ({ name: prefix + m.id, size: 0, modified_at: '', details: {} }))
      } catch {
        return []
      }
    },

    async *chat(req, signal) {
      const res = await post(build(req, true), signal)
      const reader = res.body!.getReader()
      const dec = new TextDecoder()
      const t0 = performance.now()
      const acc = new Map<number, { name: string; args: string }>()
      let buf = ''
      let usage: { prompt_tokens?: number; completion_tokens?: number } | undefined
      let timings: Timings | undefined
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        let i
        while ((i = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, i).trim()
          buf = buf.slice(i + 1)
          if (!line.startsWith('data:')) continue
          const data = line.slice(5).trim()
          if (!data || data === '[DONE]') continue
          const obj = JSON.parse(data)
          if (obj.error) throw new Error(obj.error.message ?? String(obj.error))
          if (obj.usage) usage = obj.usage
          if (obj.timings) timings = obj.timings
          const delta = obj.choices?.[0]?.delta
          if (!delta) continue
          for (const tc of delta.tool_calls ?? []) {
            const cur = acc.get(tc.index ?? 0) ?? { name: '', args: '' }
            if (tc.function?.name) cur.name = tc.function.name
            if (tc.function?.arguments) cur.args += tc.function.arguments
            acc.set(tc.index ?? 0, cur)
          }
          const thinking = delta.reasoning_content ?? delta.reasoning
          if (delta.content || thinking) yield { message: { content: delta.content ?? '', thinking } }
        }
      }
      yield finalChunk(
        [...acc.values()].map((c) => ({ function: { name: c.name, arguments: c.args } })),
        usage,
        timings,
        (performance.now() - t0) * 1e6,
      )
    },

    async chatOnce(req) {
      const res = await post(build(req, false))
      const d = await res.json()
      return { message: { content: d.choices?.[0]?.message?.content ?? '' }, done: true }
    },
  }
}

/** The closing chunk in Ollama's shape. Server timings (generation only) beat wall-clock time for tok/s. */
export function finalChunk(
  tool_calls: { function: { name: string; arguments: string } }[],
  usage: { prompt_tokens?: number; completion_tokens?: number } | undefined,
  timings: Timings | undefined,
  wallNs: number,
): ChatChunk {
  const gen = timings?.predicted_ms != null ? timings.predicted_ms * 1e6 : wallNs
  return {
    message: { tool_calls },
    done: true,
    eval_count: timings?.predicted_n ?? usage?.completion_tokens,
    eval_duration: gen,
    prompt_eval_count: timings?.prompt_n ?? usage?.prompt_tokens,
    total_duration: wallNs,
  }
}
