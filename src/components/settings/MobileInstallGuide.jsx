import { useEffect, useState } from 'react';

// Detect presentation mode only; never infer installation success or request extra permissions.
export default function MobileInstallGuide() {
  const [standalone,setStandalone]=useState(false);
  useEffect(()=>{
    const media=window.matchMedia('(display-mode: standalone)');
    const update=()=>setStandalone(media.matches || ('standalone' in navigator && navigator.standalone===true));
    update();media.addEventListener?.('change',update);
    return()=>media.removeEventListener?.('change',update);
  },[]);
  return <section className="space-y-2 rounded-xl border border-border bg-card p-4" aria-labelledby="mobile-install-title">
    <h3 id="mobile-install-title" className="text-sm font-semibold">EYLO on mobile & desktop</h3>
    <p className="text-xs leading-5 text-muted-foreground">Web app installation preview. It uses this same website and account, not a separate native app. Browser and operating-system support varies.</p>
    {standalone?<p role="status" className="text-xs">Current window reports standalone display mode.</p>:<div className="space-y-2 text-sm"><p><strong>Android / desktop:</strong> open the browser menu and look for Install app or Add to home screen, if available.</p><p><strong>iPhone / iPad:</strong> in Safari, use Share, then Add to Home Screen, if offered.</p></div>}
    <p className="text-xs leading-5 text-muted-foreground">No automatic download, service worker registration, permission prompt or private-data cache is triggered by this guide. Sign-in and cloud features still need connectivity; offline preparation is separate.</p>
  </section>;
}
