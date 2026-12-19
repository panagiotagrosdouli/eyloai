# EYRA AI provider policy

## Provider selection

- Default: no provider.
- `EYRA_AI_PROVIDER=ollama`: local Ollama only.
- `EYRA_AI_PROVIDER=openai`: explicit metered/provider opt-in.
- Unknown or missing provider: fail closed.

## Safeguards

- No silent fallback to OpenAI.
- Ollama HTTP is restricted to local loopback hosts.
- Public deployments must not assume an owner's Ollama is reachable.
- OpenAI keys remain server-only.
- Local and hosted availability must be labeled separately.
- Usage limits/caching/resource monitoring remain required before public AI expansion.

## Current implementation

`server/eyra-ai-provider.mjs` resolves provider selection and `api/eyra.js` routes requests through it. A focused 4-test provider gate passes.
