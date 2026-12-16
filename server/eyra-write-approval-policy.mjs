// Feature intent and operational readiness are separate security decisions.
// Only explicitly disabled/unset exact approval retains the historical mode.
export function eyraWriteApprovalMode(env = process.env) {
  const configured = env.EYRA_FIELD_APPROVAL_ENABLED;
  if (configured === undefined || configured === 'false') return 'legacy';
  if (configured !== 'true') return 'unavailable';
  return env.EYRA_DURABLE_RUNS_ENABLED === 'true'
    && typeof env.EYRA_WRITE_APPROVAL_SECRET === 'string'
    && Buffer.byteLength(env.EYRA_WRITE_APPROVAL_SECRET, 'utf8') >= 32
    ? 'exact' : 'unavailable';
}
