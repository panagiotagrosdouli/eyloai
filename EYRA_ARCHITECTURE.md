# EYRA architecture

EYRA uses authenticated server handlers, workspace/tool boundaries, usage controls and structured response contracts. Provider access is separate and explicit.

## Provider state

- Default: no provider.
- Ollama: local inference where owner-operated.
- OpenAI: optional metered provider requiring explicit configuration.
- No silent provider fallback.

## Required ongoing verification

- Conversation streaming/history/context.
- Tool authorization and approval.
- Memory consent/isolation/deletion.
- Agent status/cancellation/audit.
- Citation/source handling.
- Cancellation and incomplete-stream behavior.
- Public-hosted/local availability labels.
