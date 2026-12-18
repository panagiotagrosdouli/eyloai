// Deliberate indexable public routes, not every React Router route or search query.
export const PUBLIC_SEO_ROUTES = Object.freeze([
  [
    "/",
    "EYLO — Research begins with evidence",
    "Discover source-linked research, think with EYRA and organize notes, projects and next steps in one connected research workspace."
  ],
  [
    "/discover",
    "Research discovery | EYLO",
    "Find scholarly papers across disciplines and follow links to original research records."
  ],
  [
    "/academics",
    "Find researchers | EYLO",
    "Explore researchers, institutions and academic collaborators through their publicly available work."
  ],
  [
    "/careers",
    "Research opportunities | EYLO",
    "Explore available academic careers, research opportunities and PhD pathways."
  ],
  [
    "/start",
    "Getting started | EYLO",
    "Explore public research discovery and learn how to organize your research in EYLO."
  ],
  [
    "/plans",
    "Plans and early access | EYLO",
    "Review EYLO's plans and current access options for research and workspace tools."
  ],
  [
    "/contact",
    "Contact EYLO",
    "Find contact information and check current message delivery availability."
  ],
  [
    "/company",
    "About EYLO",
    "Learn about EYLO's approach to connected research, evidence and responsible AI."
  ],
  [
    "/company/what-we-do",
    "What we do | EYLO",
    "Discover source-linked scholarship, think with EYRA and organize research projects."
  ],
  [
    "/company/vision",
    "Our vision | EYLO",
    "Learn how EYLO aims to make trustworthy knowledge easier to navigate."
  ],
  [
    "/company/careers",
    "Careers and collaboration | EYLO",
    "Learn about research technology, academic collaboration and opportunities to connect with EYLO."
  ]
]);
export const VERCEL_SITE = 'https://eyloai.vercel.app/';
export const PAGES_SITE = 'https://panagiotagrosdouli.github.io/eyloai/';

export function canonicalPublicUrl(path, githubPages = false) {
  const relative = path.replace(/^\//, '');
  return new URL(relative && githubPages ? relative + '/' : relative, githubPages ? PAGES_SITE : VERCEL_SITE).href;
}

export function publicSitemap(githubPages = false) {
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    PUBLIC_SEO_ROUTES.map(([path]) => '  <url><loc>' + canonicalPublicUrl(path, githubPages) + '</loc></url>').join('\n') +
    '\n</urlset>\n';
}
