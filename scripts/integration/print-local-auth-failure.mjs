// Public CI logs must never contain database messages, SQL, or credentials.
// Emit only fixed labels and allowlisted SQLSTATE codes, not source text.
import { createInterface } from 'node:readline';
const states = new Set(['23502','23503','23505','23514','42501','40001','42P01','42703','42883','22012','P0001','XX000','42601','42702','42710','42P07','42809','42P13','0A000']);
const counts = new Map();
const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
const backendStages = new Set(["canonical local schema","anonymous memory search grant","disabled memory RLS","restored local schema","procedure impersonating RPC","view impersonating supervision table","view impersonating memory table","object-kind controls rolled back"]);
const startupStages = new Set(['docker-start', 'postgres-readiness', 'image-pull-primary', 'image-pull-mirror', 'container-run']);
for await (const line of lines) {
  // Keep only fixed, non-sensitive phase labels so a failed bundle replay is diagnosable.
  if (/^(?:PASS:|NOT ACTIVATED:|RESTORATION source applied locally:|RECOVERY candidate applied locally)/.test(line)) {
    console.log(line);
    continue;
  }
  if (line.startsWith('LOCAL_POSTGRES_STARTUP_FAILURE: ')) {
    const stage = line.slice('LOCAL_POSTGRES_STARTUP_FAILURE: '.length);
    if (startupStages.has(stage)) counts.set('Local PostgreSQL startup stage: ' + stage, 1);
    continue;
  }
  if (/^\s*(?:docker:\s*)?Error response from daemon:.*(?:toomanyrequests|too many requests)/i.test(line)) {
    const label = 'Docker registry throttling';
    counts.set(label, (counts.get(label) || 0) + 1);
    continue;
  }
  if (line.startsWith('BACKEND_CONTRACT_FAILURE: ')) {
    const stage = line.slice('BACKEND_CONTRACT_FAILURE: '.length);
    if (backendStages.has(stage)) counts.set('Backend contract stage: ' + stage, 1);
    continue;
  }
  if (!/error|constraint|foreign key|deleting user|auth\.users/i.test(line)) continue;
  const match = line.match(/\bSQLSTATE\s*[:=]?\s*([0-9A-Z]{5})\b/i) || line.match(/\bERROR:\s+([0-9A-Z]{5}):/);
  const code = match?.[1]?.toUpperCase();
  const label = states.has(code) ? `SQLSTATE ${code}` : 'unclassified error context';
  counts.set(label, (counts.get(label) || 0) + 1);
}
console.log('Disposable Auth/PostgreSQL diagnostics (metadata only):');
if (!counts.size) console.log('No matching error context.');
for (const [label, count] of [...counts].sort()) console.log(`${label}: ${count}`);
