import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read = path => readFileSync(new URL('../src/'+path,import.meta.url),'utf8');
test('history requests carry initiating account and bounded cancellation',()=>{
 const history=read('lib/eyra-history.js'),ui=read('components/eyra/EyraCommandCenter.jsx');
 assert.match(history,/sessionRequest\(url, init/);
 assert.match(history,/invalidateAuthentication, expectedUserId/);
 assert.match(read('lib/auth/sessionRequest.mjs'),/ownerId !== expectedUserId/);
 assert.match(history,/AbortSignal.timeout\(15000\)/);
 assert.match(ui,/saveEyraConversation\(title, conversationMessages, identity.id, owner\)/);
});
test('meeting and learning workspaces remount per owner and serialize writes',()=>{
 for(const name of ['Meetings','Learn']) {const s=read('pages/'+name+'.jsx');assert.match(s,/key=\{user.id\} ownerId=\{user.id\}/);assert.match(s,/operationRef.current = true/);}
 assert.match(read('pages/Meetings.jsx'),/Meeting.create\(plan, ownerId\)/);
 assert.match(read('pages/Learn.jsx'),/courseRef.current !== lesson.course_id/);
});
