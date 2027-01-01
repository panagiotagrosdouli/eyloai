import test from 'node:test';
import assert from 'node:assert/strict';
import { toBibTeX, toRIS, escapeBibTeXText, publicBibliographyUrl } from '../src/utils/citation-export.js';

test('BibTeX exports available metadata without inventing fields', () => {
  const result = toBibTeX([{ title: 'Safe Navigation', authors: 'Ada Lovelace and Grace Hopper', year: 2026, doi: 'https://doi.org/10.1234/example', url: 'https://example.org/paper' }]);
  assert.match(result, /@misc\{lovelace20261,/);
  assert.match(result, /author = \{Ada Lovelace and Grace Hopper\}/);
  assert.match(result, /doi = \{10\.1234\/example\}/);
});
test('RIS exports authors separately and terminates each record', () => {
  const result = toRIS([{title:'Paper',authors:'Ada Lovelace and Grace Hopper',year:2025}]);
  assert.match(result, /AU  - Ada Lovelace\r\nAU  - Grace Hopper/);
  assert.match(result, /ER  - $/);
  assert.doesNotMatch(result, /DO  - /);
});
test('empty results export no invented references', () => {
  assert.equal(toBibTeX([]), '');
  assert.equal(toRIS([]), '');
});

test('internal Library record IDs are never invented as public reference URLs', () => {
  const source = { id: 'secret-internal-uuid', title: 'Stored paper', authors: 'Jane Doe', year: 2025 };
  assert.doesNotMatch(toBibTeX([source]), /secret-internal-uuid|url = /);
  assert.doesNotMatch(toRIS([source]), /secret-internal-uuid|UR  - /);
});

test('unsafe URLs and invalid DOIs are omitted from reference-manager exports', () => {
  const source = { title: 'Test study', doi: 'not a doi', url: 'javascript:alert(1)' };
  assert.doesNotMatch(toBibTeX([source]), /url = |doi = |javascript:/);
  assert.doesNotMatch(toRIS([source]), /UR  - |DO  - |javascript:/);
});

test('valid HTTPS DOI and publication URL remain usable in bibliography exports', () => {
  const source = { title: 'Evidence study', doi: 'https://doi.org/10.1000/xyz', url: 'https://publisher.example/record' };
  assert.match(toBibTeX([source]), /doi = \{10\.1000\/xyz\}/);
  assert.match(toBibTeX([source]), /url = \{https:\/\/publisher\.example\/record\}/);
  assert.match(toRIS([source]), /DO  - 10\.1000\/xyz/);
});

test('journal records export publication, issue, page and publisher metadata in reference-manager fields', () => {
  const paper = {
    title: 'Evidence in practice', authors: ['Ada Lovelace', 'Grace Hopper'], year: 2025,
    type: 'journal-article', source: 'OpenAlex', journal: 'Journal of Research', volume: '12', issue: '4',
    page: '101–118', publisher: 'Academic Press', doi: '10.1234/research',
  };
  const bib = toBibTeX([paper]);
  const ris = toRIS([paper]);

  assert.match(bib, /^@article\{/);
  assert.match(bib, /journal = \{Journal of Research\}/);
  assert.match(bib, /volume = \{12\}/);
  assert.match(bib, /number = \{4\}/);
  assert.match(bib, /pages = \{101–118\}/);
  assert.match(bib, /publisher = \{Academic Press\}/);
  assert.match(ris, /^TY  - JOUR/);
  assert.match(ris, /T2  - Journal of Research/);
  assert.match(ris, /VL  - 12/);
  assert.match(ris, /IS  - 4/);
  assert.match(ris, /SP  - 101\r\nEP  - 118/);
  assert.match(ris, /PB  - Academic Press/);
});

test('reference exports never mislabel a scholarly index as a journal', () => {
  const paper = { title: 'Preprint', source: 'arXiv', type: 'preprint' };
  assert.match(toBibTeX([paper]), /^@misc\{/);
  assert.doesNotMatch(toBibTeX([paper]), /journal = /);
  assert.match(toRIS([paper]), /^TY  - GEN/);
  assert.doesNotMatch(toRIS([paper]), /T2  - /);
});

test('BibTeX escapes all TeX syntax characters without corrupting introduced commands', () => {
  assert.equal(escapeBibTeXText('A&B 50% #1_$ \\ {note} ~ ^'),
    String.raw`A\&B 50\% \#1\_\$ \textbackslash{} \{note\} \textasciitilde{} \textasciicircum{}`);
  const output = toBibTeX([{ title:'Methods & Results: 50% of A_B', authors:'Jane #Doe', year:2026 }]);
  assert.match(output, /Methods \\\& Results: 50\\% of A\\_B/);
  assert.match(output, /Jane \\#Doe/);
});

test('Unicode multiple authors, diacritics and missing optional fields survive both formats', () => {
  const paper = { title:'Études sur les protéines — Αθήνα', authors:['Ana María López', 'Émile Durkheim', 'Νίκη Παπαδοπούλου'] };
  const bib = toBibTeX([paper]);
  const ris = toRIS([paper]);
  assert.ok(bib.includes('Études sur les protéines — Αθήνα'));
  assert.ok(bib.includes('Ana María López and Émile Durkheim and Νίκη Παπαδοπούλου'));
  assert.equal(ris.match(/^AU  - /gm)?.length, 3);
  assert.ok(ris.includes('TI  - Études sur les protéines — Αθήνα'));
  assert.doesNotMatch(bib, /year = |doi = /);
  assert.doesNotMatch(ris, /PY  - |DO  - /);
});

test('records with duplicate titles still receive distinct citation keys', () => {
  const papers = [
    {title:'Same title',authors:'Ada Lovelace',year:2025},
    {title:'Same title',authors:'Ada Lovelace',year:2025},
  ];
  const keys = [...toBibTeX(papers).matchAll(/@misc\{([^,]+),/g)].map(item => item[1]);
  assert.equal(new Set(keys).size, 2);
});

test('private, local, signed and auth-bearing URLs are never exported as public sources', () => {
  const blocked = [
    'http://localhost:54321/private', 'http://127.0.0.1/data',
    'http://192.168.1.20/report', 'http://10.0.0.3/paper',
    'http://169.254.169.254/latest', 'https://lab.internal/record',
    'https://eyloai.vercel.app/projects/secret',
    'https://kbzjngpzxpniaumlupaa.supabase.co/storage/v1/object/sign/private/file?token=secret',
    'https://publisher.example/article?access_token=secret',
    'https://user:pass@publisher.example/study',
    'javascript:alert(1)', 'file:///secret', '/workspace/projects/xyz',
  ];
  for (const url of blocked) {
    assert.equal(publicBibliographyUrl(url), '', url);
    assert.doesNotMatch(toBibTeX([{title:'Paper',url}]), /url = /);
    assert.doesNotMatch(toRIS([{title:'Paper',url}]), /UR  - /);
  }
  assert.equal(publicBibliographyUrl('https://publisher.example/record?ref=scientific#private-fragment'),
    'https://publisher.example/record?ref=scientific');
});

test('large collections have one distinct well-delimited bibliography record per item', () => {
  const papers = Array.from({length:500}, (_,index) => ({
    title:'Study '+index, authors:[{name:'María García'}, {display_name:'José Álvarez'}],
    year: 2020 + index % 7, doi: '10.5555/paper.'+index,
    url: 'https://publisher.example/articles/'+index,
  }));
  const bib = toBibTeX(papers), ris = toRIS(papers);
  assert.equal([...bib.matchAll(/^@misc\{/gm)].length, 500);
  assert.equal(new Set([...bib.matchAll(/^@misc\{([^,]+),/gm)].map(item => item[1])).size, 500);
  assert.equal([...ris.matchAll(/^ER  - $/gm)].length, 500);
  assert.equal([...ris.matchAll(/^AU  - /gm)].length, 1000);
  assert.ok(!bib.includes('undefined'));
  assert.ok(!ris.includes('undefined'));
});

test('untrusted years cannot inject BibTeX keys or fields', () => {
  const bib = toBibTeX([{ title: 'Study', authors: 'Ada Lovelace', year: '2025}, injected={value' }]);
  assert.match(bib, /^@misc\{lovelacend1,\n/);
  assert.doesNotMatch(bib, /injected|year = /);
});

test('DOI and URL values are escaped as literal BibTeX fields', () => {
  const bib = toBibTeX([{ title: 'Study', doi: '10.1234/a}#b_{c}%25d', url: 'https://publisher.example/a%20b?q=x_y&z=2' }]);
  assert.ok(bib.includes(String.raw`doi = {10.1234/a\}\#b\_\{c\}\%d}`));
  assert.ok(bib.includes(String.raw`url = {https://publisher.example/a\%20b?q=x\_y\&z=2}`));
});

test('exports share DOI prefix/encoding validation with citation verification', () => {
  for (const doi of ['doi:10.1234/EXAMPLE', 'https://doi.org/10.1234%2FEXAMPLE']) {
    assert.match(toRIS([{ title: 'Study', doi }]), /DO  - 10\.1234\/example/);
    assert.match(toBibTeX([{ title: 'Study', doi }]), /doi = \{10\.1234\/example\}/);
  }
  assert.doesNotMatch(toRIS([{ title: 'Study', doi: '10.1234/bad%ZZ' }]), /DO  - /);
});

test('semicolon-separated authors with ordinary spacing remain distinct RIS authors', () => {
  for (const authors of ['Ada Lovelace; Grace Hopper', 'Ada Lovelace;Grace Hopper', 'Ada Lovelace ; Grace Hopper']) {
    const ris = toRIS([{ title: 'Study', authors }]);
    assert.equal([...ris.matchAll(/^AU  - /gm)].length, 2);
    assert.match(ris, /AU  - Ada Lovelace\r\nAU  - Grace Hopper/);
  }
});

test('IPv6 local and mapped-private hosts stay private while public IPv6 remains usable', () => {
  for (const url of ['http://[::]/study', 'http://[::ffff:127.0.0.1]/study', 'http://[::ffff:192.168.1.1]/study', 'http://[fd00::abcd]/study', 'http://[fe90::1]/study']) {
    assert.equal(publicBibliographyUrl(url), '', url);
  }
  assert.equal(publicBibliographyUrl('https://[2606:4700:4700::fc]/study'), 'https://[2606:4700:4700::fc]/study');
});

test('publishing export preserves explicit books, chapters and conference papers without false journal fields', () => {
  for (const [type,bibKind,risKind] of [
    ['book','book','BOOK'], ['book-chapter','incollection','CHAP'],
    ['conference-paper','inproceedings','CPAPER'], ['proceedings-article','inproceedings','CPAPER'],
    ['dissertation','misc','THES'], ['report','misc','RPRT'],
    ['preprint','misc','GEN'], ['conference-abstract','misc','GEN'],
    ['unrecognized-provider-type','misc','GEN']
  ]) {
    const paper={title:'Scholarly record',type,booktitle:'Collected research',venue:'Provider venue',publisher:'Academic Press'};
    const bib=toBibTeX([paper]),ris=toRIS([paper]);
    assert.ok(bib.startsWith('@'+bibKind+'{'),type);
    assert.ok(ris.startsWith('TY  - '+risKind+'\r\n'),type);
    assert.doesNotMatch(bib,/journal = /);
    if(bibKind==='incollection'||bibKind==='inproceedings'){
      assert.ok(bib.includes('booktitle = {Collected research}'));
      assert.ok(ris.includes('T2  - Collected research'));
    }
  }
});
test('untyped books are not inferred as journal articles; explicit journal aliases remain supported',()=>{
  assert.ok(toBibTeX([{title:'Unknown record',booktitle:'Collected works'}]).startsWith('@misc{'));
  for(const type of ['article-journal','JournalArticle','review-article']){
    const paper={title:'Paper',publication_type:type,journal:'Journal of Methods'};
    assert.ok(toBibTeX([paper]).startsWith('@article{'));
    assert.ok(toRIS([paper]).startsWith('TY  - JOUR'));
  }
  assert.ok(toBibTeX([{title:'Paper',journal:'Journal of Methods'}]).startsWith('@article{'));
});

test('index names in explicit journal or container fields are never exported as publication venues',()=>{
  for(const name of ['Crossref','OpenAlex','PubMed','arXiv','Europe PMC','Semantic Scholar','Web of Science']){
    const record={title:'Paper',journal:name,venue:name,container_title:name,source:name};
    assert.match(toBibTeX([record]),/^@misc\{/);
    assert.doesNotMatch(toBibTeX([record]),/journal = /);
    assert.doesNotMatch(toRIS([{...record,type:'journal-article'}]),/T2  - /);
    assert.doesNotMatch(toBibTeX([{...record,type:'book-chapter',booktitle:name}]),/booktitle = /);
    assert.match(toBibTeX([{...record,publication_title:'Journal of Methods'}]),/journal = \{Journal of Methods\}/);
  }
});
test('conflicting explicit publication classifications remain generic; aliases agree',()=>{
  for(const [type,publication_type] of [['journal-article','preprint'],['book','journal-article'],['conference-paper','book-chapter'],['unknown','journal-article']]){
    const record={title:'Study',type,publication_type,journal:'Journal of Methods'};
    assert.match(toBibTeX([record]),/^@misc\{/);assert.match(toRIS([record]),/^TY  - GEN/);
    assert.doesNotMatch(toBibTeX([record]),/journal = |booktitle = /);
  }
  for(const record of [
    {type:'journal-article',publication_type:'article-journal',journal:'Journal of Methods'},
    {type:' ',publication_type:'journal-article',journal:'Journal of Methods'},
  ])assert.match(toBibTeX([{title:'Study',...record}]),/^@article\{/);
  assert.match(toBibTeX([{title:'Study',type:{},journal:'Journal of Methods'}]),/^@misc\{/);
  assert.match(toBibTeX([{title:'Study',booktitle:'Collected works',type:'journal-article'}]),/^@article\{/);
  assert.doesNotMatch(toBibTeX([{title:'Study',booktitle:'Collected works',type:'journal-article'}]),/journal = /);
});


test('bibliography exports reject internal hostname variants and cloud credentials', () => {
  const urls = [
    'https://eyloai.vercel.app./paper',
    'https://example.supabase.co./storage/v1/object/public/paper.pdf',
    'https://example.supabase.co/Storage/v1/object/public/paper.pdf',
    ...['X-Amz-Security-Token', 'X-Goog-Signature', 'X-Goog-Credential', 'authorization', 'client_secret', 'password'].map(key => 'https://publisher.example/paper?' + key + '=test-secret'),
  ];
  for (const url of urls) {
    assert.equal(publicBibliographyUrl(url), '');
    assert.doesNotMatch(toBibTeX([{ title: 'Paper', url }]), /url = /);
    assert.doesNotMatch(toRIS([{ title: 'Paper', url }]), /UR  - /);
  }
  assert.equal(publicBibliographyUrl('https://publisher.example/paper?article=123'), 'https://publisher.example/paper?article=123');
});


test('structured author metadata preserves given and family names and ignores malformed values', () => {
  const paper = { title: 'Paper', authors: [{ given: 'Ada', family: 'Lovelace' }, { name: {} }, null, { display_name: 'Grace Hopper' }] };
  assert.match(toBibTeX([paper]), /author = \{Ada Lovelace and Grace Hopper\}/);
  assert.match(toRIS([paper]), /AU  - Ada Lovelace\r\nAU  - Grace Hopper/);
  assert.doesNotMatch(toBibTeX([{ title: 'Paper', authors: {} }]), /author = /);
});


test('citation exports tolerate missing collections and malformed records', () => {
  for (const exportRecords of [toBibTeX, toRIS]) {
    for (const invalid of [null, undefined, {}, 'invalid']) assert.equal(exportRecords(invalid), '');
    const paper = { title: 'Valid paper' };
    assert.equal(exportRecords([null, false, [], 'invalid', paper]), exportRecords([paper]));
  }
});
