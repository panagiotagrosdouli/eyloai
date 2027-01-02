// Only known workspace destinations may become registration return paths.
// Never use visitor-supplied URLs or include personal data in this link.
const WORKSPACE_DESTINATIONS = new Set(['/projects', '/library', '/learn', '/home?eyra=open', '/home', '/documents/new', '/documents/new?template=paper', '/research-gaps', '/literature-review', '/opportunities', '/labs/data', '/cv-builder']);

export function publicWorkspaceHref(path, signedIn = false) {
  if (!WORKSPACE_DESTINATIONS.has(path)) throw new Error('Unknown public workspace destination.');
  return signedIn === true ? path : '/register?from=' + encodeURIComponent(path);
}
