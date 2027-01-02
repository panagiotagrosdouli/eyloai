// Who works on a topic, read from the papers that were found. A person is listed
// with those papers, so the reason is visible. This is authorship, not a rating.
const AUTHOR = /^https:\/\/openalex\.org\/A\d+$/i;
const safeLink = paper => /^https?:\/\//i.test(String(paper?.url || '')) ? paper.url : paper?.doi ? `https://doi.org/${String(paper.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, '')}` : '';

/** People with more of the found papers come first, then those who lead one (first or last author). */
export function peopleOfPapers(papers, limit = 8) {
  const people = new Map();
  for (const paper of Array.isArray(papers) ? papers : []) {
    if (paper?.is_retracted === true || paper?.publication_status === 'retracted') continue;
    const authors = Array.isArray(paper?.authorships) ? paper.authorships : [];
    authors.forEach((author, index) => {
      const id = String(author?.author_id || ''), name = String(author?.author_name || '').trim();
      if (!AUTHOR.test(id) || !name) return;
      const institution = author.institutions?.[0]?.name || '';
      const person = people.get(id) || { id, openalex_id: id, name, institution: '', affiliation_verified: false, profile_url: `https://openalex.org/authors/${id.split('/').pop()}`, papers: [], leads: 0, order: people.size };
      if (!person.institution && institution) Object.assign(person, { institution, affiliation_verified: true });
      if (index === 0 || index === authors.length - 1) person.leads += 1;
      person.papers.push({ title: String(paper.title || '').slice(0, 300), year: paper.year || null, url: safeLink(paper) });
      people.set(id, person);
    });
  }
  return [...people.values()].sort((a, b) => b.papers.length - a.papers.length || b.leads - a.leads || a.order - b.order)
    .slice(0, limit).map(({ leads: _leads, order: _order, ...person }) => person);
}
