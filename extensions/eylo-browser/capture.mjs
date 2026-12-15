const DOI = /^10\.\d{4,9}\/[A-Z0-9._;()/:+-]+$/i;
const titleText = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,240).replace(/[\uD800-\uDFFF]/gu,'\uFFFD') : '';
export function captureActiveReference(tab) {
  const url = typeof tab?.url === 'string' ? tab.url : '';
  if (!/^https:\/\//i.test(url)) throw new Error('Open an HTTPS research page first.');
  // Only an exact DOI resolver URL can supply a DOI. Other page URLs never leave the active tab context.
  const match = /^https:\/\/(?:dx\.)?doi\.org\/(10\.\d{4,9}\/[^?#]+)(?:[?#].*)?$/i.exec(url);
  const candidate = match ? match[1].toLowerCase() : '';
  const doi = DOI.test(candidate) && candidate.length<=300 && !candidate.split('/').some(part=>part==='.'||part==='..') ? candidate : '';
  const title = titleText(tab.title);
  if (!title && !doi) throw new Error('No usable title or DOI was available.');
  return { title, doi };
}
export function normalizeCapture(value) {
  const title=titleText(value?.title);
  const doi=typeof value?.doi==='string'?value.doi.trim().toLowerCase():'';
  if(doi && (!DOI.test(doi)||doi.length>300||doi.split('/').some(part=>part==='.'||part==='..'))) throw new Error('Enter a valid DOI or leave it empty.');
  if(!title&&!doi) throw new Error('Enter a title or DOI.');
  return {title,doi,sourceUrl:doi?'https://doi.org/'+doi:'',verification:'Unverified user-reviewed metadata'};
}
export function eyloDiscoveryUrl(query) {
  const value=typeof query==='string'?query.trim():'';
  if(!value||value.length>240) throw new Error('Enter a public search query of 1–240 characters.');
  return 'https://eyloai.vercel.app/discover?q='+encodeURIComponent(value);
}

/** A long DOI cannot be shortened into a different identifier. */
export function captureSearchText(value) {
  const {title,doi}=normalizeCapture(value);
  return doi && doi.length<=240 ? doi : title;
}
