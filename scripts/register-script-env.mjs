// Lets TypeScript scripts reuse app modules outside Next.js: resolves the "@/" alias and turns the
// `server-only` marker import (a Next.js build-time guard) into an empty module.
import { registerHooks } from 'node:module'
import '../tests/register-aliases.mjs'

registerHooks({
  resolve (specifier, context, nextResolve) {
    if (specifier === 'server-only') {
      return { url: 'data:text/javascript,', shortCircuit: true }
    }
    return nextResolve(specifier, context)
  },
})
