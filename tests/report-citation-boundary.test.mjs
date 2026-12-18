import test from 'node:test';
import assert from 'node:assert/strict';
import { checkReportCitationIds, checkEyraCitationIds } from '../src/lib/eyra-citation-ids.mjs';

test('report manifest identity cannot authorize external links or ambiguous references', () => {
  const records = [{ id: 'P1' }, { id: 'F1' }];
  const result = checkReportCitationIds('[P1; F1]', records);
  assert.equal(result.valid, true);
  assert.equal('citedSources' in result, false);
  assert.equal(checkEyraCitationIds('[P1]', records).valid, false);
  assert.equal(checkReportCitationIds('[P1]', [...records, records[0]]).valid, false);
  assert.equal(checkReportCitationIds('[P1-P3]', records).valid, false);
  assert.equal(checkReportCitationIds('[R9]', records).valid, false);
});
