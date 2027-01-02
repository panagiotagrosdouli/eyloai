import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { primaryHostAuthUrl } from '@/lib/auth/primaryHost.mjs';

/** Sends account entry pages on the GitHub Pages copy to the primary host. */
export default function PrimaryHostAuth({ children }) {
  const { pathname, search } = useLocation();
  const target = primaryHostAuthUrl(window.location.hostname, pathname, search);

  useEffect(() => {
    if (target) window.location.replace(target);
  }, [target]);

  if (!target) return children;
  return (
    <main className="grid min-h-screen place-items-center px-6 text-center">
      <p role="status">Opening secure sign-in… <a className="underline" href={target}>Continue to EYLO</a></p>
    </main>
  );
}
