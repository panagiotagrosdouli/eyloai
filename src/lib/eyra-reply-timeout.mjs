// The server may wait up to 60 seconds for the AI provider's per-minute limit
// before it starts writing (providerRetryWindow). Screens must outlast that wait.
export const EYRA_REPLY_TIMEOUT_MS = 120_000;
