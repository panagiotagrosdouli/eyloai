import test from 'node:test';
import assert from 'node:assert/strict';
import { loadThesisWorkspaceNotes, loadSavedThesisForExport } from '../src/lib/thesis-note-source.mjs';

const noteId = '30000000-0000-4000-8000-000000000001';
const chapterId = '30000000-0000-4000-8000-000000000002';
const outline = {version:1,title:'Canonical saved thesis',chapters:[{id:chapterId,title:'Methods',target_words:50,status:'writing',note_id:noteId,note_version:2,guidance:''}]};
const project = {id:'project-a',thesis_outline:outline};
const note = {id:noteId,project_id:project.id,title:'Methods',content:'Saved evidence',version:2};
const ownerId = 'owner-a';
const fixture = () => ({
  projects:{get:async(id,owner)=>{assert.equal(id,project.id);assert.equal(owner,ownerId);return project;}},
  repository:{
    list:async(sort,limit,owner)=>{assert.equal(owner,ownerId);return [note];},
    get:async(id,owner)=>{assert.equal(id,noteId);assert.equal(owner,ownerId);return note;},
  },
  projectId:project.id,ownerId,
  getSession:async(options)=>{assert.equal(options.expectedUserId,ownerId);return {user:{id:ownerId}};},
});
test('exports read the saved project twice and only include its exact linked Notes',async()=>{
  const args=fixture();let reads=0;
  const get=args.projects.get;args.projects.get=async(...values)=>{reads++;return get(...values);};
  const result=await loadSavedThesisForExport(args);
  assert.equal(reads,2);assert.equal(result.saved.title,outline.title);assert.deepEqual(result.linked,{[noteId]:note});
});
test('a concurrent change of saved outline aborts compilation',async()=>{
  const args=fixture();let reads=0;
  args.projects.get=async()=> ++reads===1?project:{...project,thesis_outline:{...outline,title:'New revision'}};
  await assert.rejects(loadSavedThesisForExport(args),/changed during export/);
});
test('a missing exact Note cannot fall back to a previously listed copy',async()=>{
  const args=fixture();args.repository.get=async()=>null;
  const result=await loadThesisWorkspaceNotes({...args,project,outline});
  assert.equal(result.notes[noteId],undefined);assert.equal(result.currentNotes[noteId],undefined);
  await assert.rejects(loadSavedThesisForExport(args),/unavailable/);
});
test('account changes before or after reads prevent export',async()=>{
  const args=fixture();let calls=0;
  args.projects.get=async()=>{calls++;return project;};
  await assert.rejects(loadSavedThesisForExport({...args,getSession:async()=>({user:{id:'other'}})}),/account changed/);
  assert.equal(calls,0);
  let sessions=0;
  await assert.rejects(loadSavedThesisForExport({...args,getSession:async()=>({user:{id:++sessions>=3?'other':ownerId}})}),/account changed/);
});
