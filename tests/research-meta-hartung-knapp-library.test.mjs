import test from 'node:test';
import assert from 'node:assert/strict';
import studentTQuantile from '@stdlib/stats-base-dists-t-quantile';
import { researchModifiedHartungKnapp } from '../src/lib/research-data-meta-analysis.mjs';

test('production Student t quantile library agrees with independent modified HK interval reference', () => {
  const data = {headers:['study','effect','se'],rows:[['a',1,1],['b',5,2]]};
  const r = researchModifiedHartungKnapp(data,'study','effect','se',{confirmed:true,minimumCellSize:1,model:'random-dl'},studentTQuantile);
  assert.equal(r.available,true);
  assert.ok(Math.abs(r.lower - (-22.336710297662744)) < 1e-7);
  assert.ok(Math.abs(r.upper - 27.586710297662744) < 1e-7);
});
