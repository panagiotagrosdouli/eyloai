import { captureActiveReference, normalizeCapture, eyloDiscoveryUrl, captureSearchText } from './capture.mjs';
const byId=id=>document.getElementById(id);
const title=byId('title'), doi=byId('doi'), query=byId('query'), status=byId('status');
let reading=false;
byId('capture').addEventListener('click',async()=>{
  if(reading)return;
  reading=true;status.textContent='';
  try{
    const [tab]=await globalThis.chrome.tabs.query({active:true,currentWindow:true});
    const result=captureActiveReference(tab);
    title.value=result.title;doi.value=result.doi;query.value=captureSearchText(result);
    status.textContent=query.value?'Review captured metadata and public search text before continuing.':'No supported automatic search text. Enter a reviewed public query or export the intact reference.';
  }catch{status.textContent='Could not read a supported HTTPS tab.';}
  finally{reading=false;}
});
byId('export').addEventListener('click',()=>{
  try{
    const reference=normalizeCapture({title:title.value,doi:doi.value});
    const payload={format:'eylo-browser-reference-v1',reference,capturedAt:new Date().toISOString()};
    const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='eylo-reference.json';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    status.textContent='Reference download requested. No workspace save was performed.';
  }catch(error){status.textContent=error.message;}
});
byId('search').addEventListener('click',async()=>{
  try{
    const url=eyloDiscoveryUrl(query.value);
    await globalThis.chrome.tabs.create({url});
    status.textContent='Opened public discovery; no automatic library save.';
  }catch{status.textContent='Enter a valid public search query and try again.';}
});
