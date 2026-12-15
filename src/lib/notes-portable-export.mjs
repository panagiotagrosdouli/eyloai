/** Local snapshot of visible saved notes; not a full account backup or import contract. */
export function buildPortableNotes(rows, owner, generatedAt = new Date()) {
  if(typeof owner!=='string'||!owner||!Array.isArray(rows)||!rows.length||rows.length>1000
    ||!(generatedAt instanceof Date)||!Number.isFinite(generatedAt.getTime())) throw new Error('Notes export unavailable.');
  const ids=new Set();
  let length=0;
  const notes=rows.map(row=>{
    if(row?.user_id!==owner||typeof row.id!=='string'||!row.id||ids.has(row.id)
      ||typeof row.title!=='string'||!row.title.trim()||row.title.length>200
      ||typeof row.content!=='string'||row.content.length>100000
      ||!Array.isArray(row.tags)||row.tags.length>30||row.tags.some(tag=>typeof tag!=='string'||tag.length>40)
      ||!Number.isSafeInteger(row.version)||row.version<1
      ||typeof row.updated_date!=='string'||!Number.isFinite(Date.parse(row.updated_date)))throw new Error('Saved note identity or content could not be verified.');
    ids.add(row.id);
    // Keep only portable fields; preserve actual saved text without normalization.
    const note={title:row.title,content:row.content,tags:[...row.tags],version:row.version,updatedAt:new Date(row.updated_date).toISOString()};
    length+=JSON.stringify(note).length;
    if(length>1000000)throw new Error('Export exceeds the 1-million-character limit. Narrow the visible notes and retry.');
    return note;
  });
  return {format:'eylo-notes-snapshot-v1',scope:'Visible loaded saved notes only',generatedAt:generatedAt.toISOString(),count:notes.length,notes};
}
