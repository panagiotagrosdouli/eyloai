import test from 'node:test';
import assert from 'node:assert/strict';
import { parseDevicePreferencesImport, selectDevicePreferences } from '../src/lib/device-preferences-import.mjs';
const file = preferences => JSON.stringify({type:'eylo-device-preferences',version:1,preferences});
test('portable preferences preserve explicit selection without transferring consent or identity', () => {
  const parsed = parseDevicePreferencesImport(file({language:'el',theme:'dark',accessibility:['large_text'],data_personalization:true,notifications_browser:true,memory_enabled:true,user_id:'other'}));
  assert.deepEqual(parsed,{language:'el',theme:'dark',accessibility:['large_text']});
  assert.deepEqual(selectDevicePreferences(parsed,['theme','memory_enabled']),{theme:'dark'});
});
test('invalid, oversized, empty and unrelated preference exports are rejected', () => {
  for (const input of ['{','{}',' '.repeat(262145),file({theme:'remote'}),file({accessibility:['focus','focus']}),file({memory_enabled:true})])
    assert.throws(() => parseDevicePreferencesImport(input));
});
