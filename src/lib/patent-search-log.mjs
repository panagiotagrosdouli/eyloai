// Fixed official entry pages. Never send project data or queries to a provider automatically.
export const PATENT_SEARCH_SOURCES = Object.freeze([
  Object.freeze({id:'epo',label:'EPO Espacenet',url:'https://www.epo.org/en/searching-for-patents/technical/espacenet',scope:'Worldwide patent publications; follow the official search link.'}),
  Object.freeze({id:'wipo',label:'WIPO PATENTSCOPE',url:'https://www.wipo.int/en/web/patentscope/',scope:'International PCT and participating patent collections.'}),
  Object.freeze({id:'uspto',label:'USPTO Patent Public Search',url:'https://www.uspto.gov/patents/search/patent-public-search',scope:'US patents and published applications; registration may be required.'}),
]);
const bounded=(value,max,label,required=false)=>{
  if(typeof value!=='string'||value.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)||required&&!value.trim())throw new Error('Invalid '+label+'.');
  return value.trim();
};
const validDate=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
export const PATENT_RECORD_FIELDS = Object.freeze([
  Object.freeze({key:'patentFamily',label:'Patent family identifier',max:160}),
  Object.freeze({key:'applicants',label:'Applicants as reported',max:500}),
  Object.freeze({key:'inventors',label:'Inventors as reported',max:500}),
  Object.freeze({key:'jurisdiction',label:'Jurisdiction as reported',max:100}),
  Object.freeze({key:'classification',label:'Patent classification as reported',max:300}),
  Object.freeze({key:'publicStatus',label:'Public status as reported',max:300}),
  Object.freeze({key:'associatedResearch',label:'Associated research publication reference',max:500}),
]);
export function buildPatentSearchLog({provider,query,searchDate,publicationNumber='',notes='',publicationDate='',statusAsOf='',...metadata}) {
  const source=PATENT_SEARCH_SOURCES.find(item=>item.id===provider);
  if(!source)throw new Error('Select an official source.');
  if(!validDate(searchDate))throw new Error('Enter a valid search date.');
  const reference=bounded(publicationNumber,80,'publication number');
  if(reference&&!/^[A-Za-z0-9][A-Za-z0-9 /.-]{0,79}$/.test(reference))throw new Error('Enter a publication number without a URL.');
  const record={};
  for(const field of PATENT_RECORD_FIELDS){
    const value=bounded(metadata[field.key]===undefined?'':metadata[field.key],field.max,field.label);
    if(value)record[field.key]=value;
  }
  for(const [key,value] of [['publicationDate',publicationDate],['statusAsOf',statusAsOf]]){
    if(value==='')continue;
    if(!validDate(value)||value>searchDate)throw new Error('Enter a valid '+key+' on or before the recorded search date.');
    record[key]=value;
  }
  if(Boolean(record.publicStatus)!==Boolean(record.statusAsOf))throw new Error('Record both the public status and its observation date, or leave both blank.');
  if(Object.keys(record).length&&!reference)throw new Error('Enter a publication number before recording patent metadata.');
  return {format:'eylo-patent-search-log-v1',source:{id:source.id,label:source.label,url:source.url},searchDate,query:bounded(query,500,'recorded search query',true),publicationNumber:reference,...(Object.keys(record).length?{record:{...record,provenance:'User-transcribed metadata; not independently verified.'}}:{}),notes:bounded(notes,4000,'notes'),provenance:'User-entered record of external search; no provider results were retrieved or verified by EYLO.',disclaimer:'Not a patentability, novelty, validity, ownership, or freedom-to-operate opinion. Search coverage and legal status must be checked independently.'};
}

/** Restore only bounded local exports; do not restore imported provenance or identity.
 * @param {string} text
 */
export function restorePatentSearchLog(text) {
  if(typeof text!=='string'||!text.length||text.length>65536)throw new Error('Patent log must be at most 64 KiB.');
  let bytes=0;
  for(const char of text){const cp=char.codePointAt(0);bytes+=cp<=0x7f?1:cp<=0x7ff?2:cp<=0xffff?3:4;}
  if(bytes>65536)throw new Error('Patent log must be at most 64 KiB.');
  let value;
  try { value=JSON.parse(text); } catch { throw new Error('Patent log is not valid JSON.'); }
  const object=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
  if(!object(value)||value.format!=='eylo-patent-search-log-v1'||!object(value.source))throw new Error('Unsupported patent log format.');
  const source=PATENT_SEARCH_SOURCES.find(item=>item.id===value.source.id);
  if(!source||value.source.url!==source.url||value.source.label!==source.label)throw new Error('Patent log source does not match the official entry.');
  if(value.record!==undefined&&!object(value.record))throw new Error('Invalid patent metadata.');
  const fields=['publicationDate','statusAsOf',...PATENT_RECORD_FIELDS.map(field=>field.key)];
  for(const key of fields){
    if(value.record&&Object.hasOwn(value.record,key)&&typeof value.record[key]!=='string')throw new Error('Invalid patent metadata.');
  }
  if(typeof value.publicationNumber!=='string'||typeof value.notes!=='string')throw new Error('Incomplete patent log.');
  const draft={provider:source.id,query:value.query,searchDate:value.searchDate,publicationNumber:value.publicationNumber,notes:value.notes,
    ...Object.fromEntries(fields.map(key=>[key,value.record?.[key]??'']))};
  const checked=buildPatentSearchLog(draft);
  return {provider:source.id,query:checked.query,searchDate:checked.searchDate,publicationNumber:checked.publicationNumber,notes:checked.notes,
    ...Object.fromEntries(PATENT_RECORD_FIELDS.map(field=>[field.key,checked.record?.[field.key]??''])),
    publicationDate:checked.record?.publicationDate??'',statusAsOf:checked.record?.statusAsOf??''};
}
