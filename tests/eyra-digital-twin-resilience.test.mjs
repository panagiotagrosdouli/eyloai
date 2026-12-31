import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/components/eyra/EyraDigitalTwin.jsx', import.meta.url), 'utf8');

test('EYRA project intelligence survives unavailable browser storage', () => {
  assert.match(source, /try \{ return localStorage\.getItem\(key\); \} catch \{ return null; \}/);
  assert.match(source, /try \{ localStorage\.setItem\(key, JSON\.stringify\(value\)\); \} catch/);
  assert.match(source, /try \{ localStorage\.removeItem\(key\); \} catch/);
});

test('EYRA project intelligence exposes a recoverable scan failure', () => {
  assert.match(source, /const \[error, setError\] = useState\(''\);/);
  assert.match(source, /setError\(scanError instanceof Error \? scanError\.message : 'EYRA could not scan this project\.'/);
  assert.match(source, /error \? 'Retry scan' : 'Scan project sources'/);
});

test('EYRA project intelligence ignores stale scan results', () => {
  assert.match(source, /const requestIdRef = useRef\(0\);/);
  assert.match(source, /if \(requestId !== requestIdRef\.current\) return;/);
});
