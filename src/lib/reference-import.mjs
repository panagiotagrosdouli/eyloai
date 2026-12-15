const MAX_BYTES=256*1024;
const MAX_RECORDS=100;
const fitsPreview=value=>typeof value==='string'&&value.length<=MAX_BYTES&&new TextEncoder().encode(value).byteLength<=MAX_BYTES;
const doiPattern=/^10\.\d{4,9}\/[A-Z0-9._;()/:+-]+$/i;
const clean=(value,max)=>value.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max);
function validDoi(value){
  const doi=value.trim().replace(/^https?:\/\/(?:dx\.)?doi\.org\//i,'').toLowerCase();
  return doi.length<=300&&doiPattern.test(doi)&&!doi.split('/').some(part=>part==='.'||part==='..')?doi:'';
}
/** @typedef {{title:string,authors:string[],year:string,doi:string,type:string,invalidDoi?:boolean}} ImportedReference */
/** @typedef {{records:(ImportedReference & {duplicateDoi:boolean})[],skipped:number}} ReferencePreview */
/** Bounded RIS subset. Never evaluate content or trust imported links.
 * @returns {ReferencePreview}
 */
export function parseReferenceRis(input) {
  if(!fitsPreview(input))throw new Error('RIS file exceeds the 256 KiB preview limit.');
  /** @type {ImportedReference[]} */
  const records=[];
  /** @type {ImportedReference | null} */
  let current=null;let skipped=0;let previous='';let doiSeen=false;
  for(const line of input.replace(/^\uFEFF/,'').split(/\r?\n|\r/)){
    if(!line.trim())continue;
    const match=/^([A-Z0-9]{2})  -\s?(.*)$/.exec(line);
    if(!match){
      // A continuation is accepted only for title text in an open record.
      if(current&&['TI','T1'].includes(previous)&&/^\s+\S/.test(line))current.title=clean(current.title+' '+line.trim(),500);
      else if(!/^\s+/.test(line))throw new Error('Unrecognized RIS line; check the file format.');
      continue;
    }
    const [,tag,value]=match;
    if(tag==='TY'){
      if(current)throw new Error('RIS record has no closing ER tag.');
      current={title:'',authors:[],year:'',doi:'',type:clean(value,30)};previous='';doiSeen=false;continue;
    }
    if(!current)throw new Error('RIS field appeared outside a record.');
    if(tag==='ER'){
      if(records.length+skipped>=MAX_RECORDS)throw new Error('Preview supports at most 100 records.');
      if(current.title||current.doi)records.push(current);else skipped++;
      current=null;previous='';continue;
    }
    const primaryTitle=(tag==='TI'||tag==='T1')&&!current.title;
    if(primaryTitle)current.title=clean(value,500);
    if((tag==='AU'||tag==='A1')&&current.authors.length<30){const author=clean(value,160);if(author)current.authors.push(author);}
    if((tag==='PY'||tag==='Y1')&&!current.year){const m=/^(\d{4})(?:$|[\/\-])/.exec(value.trim());if(m)current.year=m[1];}
    if(tag==='DO'){
      const doi=validDoi(value);
      if(doiSeen&&doi!==current.doi)throw new Error('Conflicting DOI fields in a record.');
      current.doi=doi;doiSeen=true;
      if(value.trim()&&!doi)current.invalidDoi=true;
    }
    previous=primaryTitle?tag:'';
  }
  if(current)throw new Error('Incomplete RIS record; missing ER tag.');
  if(!records.length)throw new Error('No RIS records with a title or valid DOI could be previewed.');
  const counts=new Map();
  for(const row of records)if(row.doi)counts.set(row.doi,(counts.get(row.doi)||0)+1);
  return {records:records.map(row=>({...row,duplicateDoi:Boolean(row.doi&&counts.get(row.doi)>1)})),skipped};
}
/** Never truncate a DOI into a different identifier. Fall back to the title for long DOI values. */
export function importedReferenceSearchQuery(record){
  const doi=validDoi(typeof record?.doi==='string'?record.doi:'');
  if(doi&&doi.length<=240)return {query:doi,kind:'doi'};
  // Replace unpaired surrogates, including those introduced by the bounded preview.
  const title=clean(typeof record?.title==='string'?record.title:'',240).replace(/[\uD800-\uDFFF]/gu,'\uFFFD');
  if(!title)throw new Error('A title or supported DOI is required.');
  return {query:title,kind:'title'};
}
export function importedReferenceSearchPath(record){
  return '/discover?q='+encodeURIComponent(importedReferenceSearchQuery(record).query);
}

/** Preview the versioned extension export without trusting its URLs or other claims.
 * @returns {ReferencePreview}
 */
export function parseBrowserReference(input) {
  if(!fitsPreview(input))throw new Error('Reference file exceeds the 256 KiB preview limit.');
  const payload=JSON.parse(input.replace(/^\uFEFF/,''));
  if(payload?.format!=='eylo-browser-reference-v1'||!payload.reference||Array.isArray(payload.reference)
    ||typeof payload.reference.title!=='string'||payload.reference.title.length>240
    ||typeof payload.reference.doi!=='string'||payload.reference.doi.length>300)throw new Error('Choose a supported EYLO Browser reference export.');
  const title=clean(payload.reference.title,240).replace(/[\uD800-\uDFFF]/gu,'\uFFFD');
  const rawDoi=payload.reference.doi.trim();
  const doi=validDoi(rawDoi);
  if(rawDoi&&!doi)throw new Error('The captured DOI is invalid.');
  if(!title&&!doi)throw new Error('The reference has no title or valid DOI.');
  // Deliberately omit supplied links, capture timestamp and untrusted verification claims.
  return {records:[{title,doi,authors:[],year:'',type:'Browser capture',duplicateDoi:false}],skipped:0};
}
export function previewReferenceSearch(record) {
  try {
    const {query,kind}=importedReferenceSearchQuery(record);
    return {path:'/discover?q='+encodeURIComponent(query),kind};
  } catch {
    return null;
  }
}
