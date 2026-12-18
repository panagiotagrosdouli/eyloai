// Network-independent assertions for disposable Notes CRUD acceptance.
function check(ok, step) {
  if (!ok) throw new Error('Notes isolation: ' + step);
}
export async function verifyNotesIsolation({request, a, b, ids}) {
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  check(uuid.test(a?.userId || '') && uuid.test(b?.userId || '') && a.userId !== b.userId, 'distinct identities required');
  check(Array.isArray(ids) && ids.length === 4 && new Set(ids).size === 4 && ids.every(id => uuid.test(id)), 'four unique fixture IDs required');
  const actors = [a,b], pending = new Set();
  const data = (id,phase) => ({title:'Synthetic security fixture '+id,content:phase,tags:[]});
  const call = (actor,method,id,body,owner) => request({actor,method,id,body,owner});
  const rows = (r,step) => {
    check(r.status >= 200 && r.status < 300 && Array.isArray(r.rows),step);
    return r.rows;
  };
  const denied = (r,step) => check((r.status === 403 && r.code === '42501') || (r.status === 200 && Array.isArray(r.rows) && r.rows.length === 0),step);
  const get = async (actor,id) => rows(await call(actor,'GET',id),'owner read failed');
  const expected = async (actor,id,phase,version) => {
    const found = await get(actor,id), row = found[0];
    check(found.length === 1 && row?.id === id && row.user_id === actor.userId && row.version === version
      && row.data?.title === data(id,phase).title && row.data.content === phase
      && Array.isArray(row.data.tags) && row.data.tags.length === 0 && Object.keys(row.data).length === 3,
    'owner fixture state changed or missing');
  };
  let failure, cleanupFailed = false;
  try {
    for (const id of ids) for (const actor of actors) check((await get(actor,id)).length === 0,'fixture ID already visible');
    for (let i=0;i<2;i++) {
      const actor=actors[i], id=ids[i];
      pending.add(id);
      const inserted=rows(await call(actor,'POST',id,{id,user_id:actor.userId,data:data(id,'created')}),'owner create failed');
      check(inserted.length===1 && inserted[0]?.id===id,'owner create receipt missing');
      await expected(actor,id,'created',1);
      const updated=rows(await call(actor,'PATCH',id,{data:data(id,'updated')}),'owner update failed');
      check(updated.length===1 && updated[0]?.id===id,'owner update receipt missing');
      await expected(actor,id,'updated',2);
    }
    for (let i=0;i<2;i++) {
      const owner=actors[i], other=actors[1-i], id=ids[i], forged=ids[i+2];
      denied(await call(other,'GET',id),'foreign read not denied');
      denied(await call(other,'PATCH',id,{data:data(id,'unauthorized')}),'foreign update not denied');
      await expected(owner,id,'updated',2);
      denied(await call(other,'DELETE',id),'foreign delete not denied');
      await expected(owner,id,'updated',2);
      denied(await call(owner,'PATCH',id,{user_id:other.userId}),'owner reassignment not denied');
      await expected(owner,id,'updated',2);
      denied(await call(other,'GET',id),'reassigned fixture visible');
      pending.add(forged);
      const rejected=await call(other,'POST',forged,{id:forged,user_id:owner.userId,data:data(forged,'forged')});
      check(rejected.status===403 && rejected.code==='42501','forged owner insert not denied');
      for (const actor of actors) check((await get(actor,forged)).length===0,'forged fixture exists');
    }
    for (let i=0;i<2;i++) {
      const actor=actors[i],id=ids[i];
      const removed=rows(await call(actor,'DELETE',id),'owner delete failed');
      check(removed.length===1 && removed[0]?.id===id,'owner delete receipt missing');
      check((await get(actor,id)).length===0,'deleted fixture still visible');
    }
  } catch (error) {
    failure=error;
  } finally {
    for (const id of pending) {
      for (const actor of actors) {
        try {
          const removed=rows(await call(actor,'DELETE',id,undefined,actor.userId),'cleanup delete failed');
          check(removed.every(row=>row?.id===id && row.user_id===actor.userId),'unexpected cleanup receipt');
        } catch { cleanupFailed=true; }
      }
      for (const actor of actors) {
        try { check((await get(actor,id)).length===0,'fixture cleanup not confirmed'); }
        catch { cleanupFailed=true; }
      }
    }
  }
  check(!cleanupFailed,'fixture cleanup not confirmed; inspect synthetic staging records');
  if (failure) throw failure;
  return {scope:'notes-only',directions:2,production_release_approved:false};
}
