import { readFile } from 'node:fs/promises';
import { diagnoseDiscoveryQuery } from './lib/discovery-diagnostics.mjs';
const [path] = process.argv.slice(2);
if (!path) throw new Error('Usage: node scripts/discovery-diagnostics.mjs snapshot.json');
const snapshot = JSON.parse(await readFile(path, 'utf8'));
if (!Array.isArray(snapshot.queries) || !snapshot.queries.length) throw new Error('No captured queries.');
const complete = Array.isArray(snapshot.requested_ids) && JSON.stringify(snapshot.requested_ids) === JSON.stringify(snapshot.queries.map(q => q.id)) && !snapshot.capture_error;
console.log(JSON.stringify({ complete_requested_capture: complete, human_relevance_evaluated: false, diagnostics: snapshot.queries.map(diagnoseDiscoveryQuery) }, null, 2));
