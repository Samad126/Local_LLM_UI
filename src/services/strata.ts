import { llamaExtras, showProps } from './llamacpp'
import { openAiProvider } from './openaiCompat'

/** Strata speaks llama-server's API (/props, extra samplers, thinking via the chat template) and also serves one model. */
export const STRATA_PREFIX = 'strata:'

const provider = openAiProvider({ prefix: STRATA_PREFIX, label: 'Strata', base: '/strata', body: llamaExtras })

export const isStrata = provider.is

export const strata = { ...provider, show: () => showProps('/strata') }
