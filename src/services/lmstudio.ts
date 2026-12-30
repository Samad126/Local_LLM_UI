import { openAiProvider } from './openaiCompat'

/** LM Studio exposes an OpenAI-compatible API; its models are namespaced with this prefix in the model list. */
export const LMSTUDIO_PREFIX = 'lmstudio:'

const provider = openAiProvider({ prefix: LMSTUDIO_PREFIX, label: 'LM Studio', base: '/lmstudio' })

export const isLmStudio = provider.is
export const lmId = provider.id

export const lmstudio = {
  ...provider,
  /** Loads a model via LM Studio's REST API. Sends no load options, so it's up to LM Studio which settings apply. */
  load: async (model: string) => {
    const res = await fetch('/lmstudio/api/v1/models/load', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: lmId(model) }),
    })
    if (!res.ok) throw new Error((await res.text().catch(() => '')) || `HTTP ${res.status}`)
  },
}
