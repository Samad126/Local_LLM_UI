import path from 'node:path'

/** Set for this app by npm, Vite or Electron. They would change how commands behave in the user's own project. */
const APP_ONLY = /^(NODE_ENV|VITE_USER_NODE_ENV|INIT_CWD|npm_.*|ELECTRON_.*)$/i

/**
 * Environment for agent commands: the user's own, without what belongs to this app.
 * NODE_ENV=production (set by `vite preview`, so also in the desktop app) makes npm silently skip devDependencies.
 */
export function commandEnv(env: NodeJS.ProcessEnv, appRoot: string): NodeJS.ProcessEnv {
  const out: NodeJS.ProcessEnv = {}
  for (const [k, v] of Object.entries(env)) if (!APP_ONLY.test(k)) out[k] = v
  // `npm run` puts the app's own tools first in PATH; a project must not pick up our tsc or vite.
  const bin = path.join(appRoot, 'node_modules', '.bin')
  if (out.PATH)
    out.PATH = out.PATH.split(path.delimiter)
      .filter((p) => p !== bin)
      .join(path.delimiter)
  return out
}
