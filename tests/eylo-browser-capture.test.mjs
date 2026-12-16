import test from 'node:test';
import assert from 'node:assert/strict';
import { captureActiveReference, normalizeCapture, eyloDiscoveryUrl, captureSearchText } from '../extensions/eylo-browser/capture.mjs';

test('browser capture preserves DOI but never the tab URL query or fragment',()=>{
 const r=captureActiveReference({title:'Paper',url:'https://doi.org/10.1234/EXAMPLE?token=secret#private'});
 assert.deepEqual(r,{title:'Paper',doi:'10.1234/example'});
 assert.equal(normalizeCapture(r).sourceUrl,'https://doi.org/10.1234/example');
});
test('other HTTPS pages provide only titles and untrusted DOI lookalikes are ignored',()=>{
 for(const url of ['https://doi.org.evil.example/10.1234/x','https://doi.org@evil.example/10.1234/x','https://example.org/private?token=secret','https://doi.org/10.1234/../x']){
  assert.deepEqual(captureActiveReference({title:'Page',url}),{title:'Page',doi:''});
 }
 assert.throws(()=>captureActiveReference({title:'Local',url:'file:///private.txt'}));
 assert.throws(()=>captureActiveReference({title:'Local',url:'chrome://settings'}));
});
test('only reviewed search text is encoded into a fixed EYLO origin',()=>{
 assert.equal(eyloDiscoveryUrl('a & b'),'https://eyloai.vercel.app/discover?q=a%20%26%20b');
 assert.throws(()=>eyloDiscoveryUrl(' '));assert.throws(()=>eyloDiscoveryUrl('a'.repeat(241)));
 assert.throws(()=>normalizeCapture({title:'',doi:'javascript:alert(1)'}));
 assert.throws(()=>normalizeCapture({title:'',doi:'10.1234/../x'}));
});

test('capture search never truncates an intact DOI into another identity',()=>{
 const doi='10.1234/'+'x'.repeat(250);
 assert.equal(normalizeCapture({title:'Paper',doi}).doi,doi);
 assert.equal(captureSearchText({title:'Paper',doi}),'Paper');
 assert.equal(captureSearchText({title:'',doi}),'');
 assert.equal(captureSearchText({title:'Paper',doi:'10.1234/example'}),'10.1234/example');
 assert.doesNotThrow(()=>eyloDiscoveryUrl(captureSearchText({title:'x'.repeat(239)+'🙂'})));
});
