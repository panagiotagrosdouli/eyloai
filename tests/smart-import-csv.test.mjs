import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSmartImportCsv, mapSmartImportWorkbook } from '../src/lib/smart-import-csv.mjs';
test('delimiter, BOM, Unicode, escaped quotes, multiline and blank observations', () => {
 for (const sep of [',',';','\t']) {
  const p = parseSmartImportCsv('\uFEFFName'+sep+'Value\r\n"Αθήνα ""A"""'+sep+'"line\n two"\r\n\r\n'+sep+'\r\n');
  assert.equal(p.delimiter,sep); assert.deepEqual(p.rows,[['Αθήνα "A"','line\n two'],['',''],['','']]);
  assert.deepEqual(mapSmartImportWorkbook(p,['Place','Value']).rows,p.rows);
 }
});
test('malformed quotation, duplicate headers, inconsistent records and bounds fail closed', () => {
 for (const input of ['a,b\n"x"z,y','a,b\nx"z,y','a,b\n"x,y','a,A\nx,y','a,b\nx,y,z']) assert.throws(()=>parseSmartImportCsv(input,','));
 assert.throws(()=>parseSmartImportCsv('a,b\n'+Array(101).fill('x,y').join('\n'),','));
 assert.throws(()=>parseSmartImportCsv('a,b\n'+ 'x'.repeat(501)+',y',','));
 assert.throws(()=>parseSmartImportCsv('a,b\nx,y',',' , {bytes:3,rows:100,columns:12,fieldCharacters:500}));
});
