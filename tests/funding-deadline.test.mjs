import test from 'node:test';
import assert from 'node:assert/strict';
import { fundingCalendarDay, fundingDaysUntil, fundingDeadlineState, fundingDateSignals } from '../src/lib/funding-deadline.mjs';
const now = Date.parse('2026-12-14T15:00:00Z');
test('calendar deadlines preserve the entire UTC date and support US provider dates',()=>{
  assert.equal(fundingDaysUntil('2026-12-14',now),0);
  assert.equal(fundingDaysUntil('12/13/2026',now,'Grants.gov'),-1);
  assert.equal(fundingDaysUntil('2026-12-15',now),1);
  assert.equal(fundingDaysUntil('2026-12-15T00:30:00+02:00',now),0);
});
test('invalid, multiple and ambiguous provider dates remain unknown',()=>{
  for(const date of ['2026-02-30','02/29/2026','2026-13-01','2026-12-14; 2027-01-01','TBD','2026-12-14T15:00:00','2026-12-14T25:00:00Z',null,123]) assert.equal(fundingCalendarDay(date),null,date);
  assert.equal(fundingCalendarDay('02/29/2026','Grants.gov'),null);
  assert.equal(fundingCalendarDay('12/13/2026','EU Funding & Tenders Portal'),null);
  assert.equal(fundingDeadlineState({deadline_days:50},now).dateState,'unknown');
  assert.equal(fundingDaysUntil('2024-02-29',Date.parse('2024-02-28T00:00:00Z')),1);
});
test('only retrieved open or posted status and known upcoming dates trigger expiring signals',()=>{
  for(const status of ['Open','posted']) assert.equal(fundingDeadlineState({status,deadline:'2026-12-14'},now).expiring,true);
  for(const status of ['Closed','forecasted','Forthcoming','Unknown',null]) assert.equal(fundingDeadlineState({status,deadline:'2026-12-14'},now).expiring,false);
  assert.equal(fundingDeadlineState({status:'Open',deadline:'2026-12-13'},now).expiring,false);
  assert.equal(fundingDeadlineState({status:'Open',deadline:'2027-05-01'},now).expiring,false);
});
test('new signals use the same seven-day window across providers and recompute stale counts',()=>{
  assert.deepEqual(fundingDateSignals({status:'Open',deadline:'2026-12-20',open_date:'2026-12-07',deadline_days:999},now),{deadline_days:6,is_expiring:true,is_new:true});
  assert.equal(fundingDateSignals({open_date:'2026-12-06'},now).is_new,false);
  assert.equal(fundingDateSignals({open_date:'2026-12-15'},now).is_new,false);
});
