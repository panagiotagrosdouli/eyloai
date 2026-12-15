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
export function buildPatentSearchLog({provider,query,searchDate,publicationNumber='',notes=''}) {
  const source=PATENT_SEARCH_SOURCES.find(item=>item.id===provider);
  if(!source)throw new Error('Select an official source.');
  if(!validDate(searchDate))throw new Error('Enter a valid search date.');
  const reference=bounded(publicationNumber,80,'publication number');
  if(reference&&!/^[A-Za-z0-9][A-Za-z0-9 /.-]{0,79}$/.test(reference))throw new Error('Enter a publication number without a URL.');
  return {format:'eylo-patent-search-log-v1',source:{id:source.id,label:source.label,url:source.url},searchDate,query:bounded(query,500,'recorded search query',true),publicationNumber:reference,notes:bounded(notes,4000,'notes'),provenance:'User-entered record of external search; no provider results were retrieved or verified by EYLO.',disclaimer:'Not a patentability, novelty, validity, ownership, or freedom-to-operate opinion. Search coverage and legal status must be checked independently.'};
}
