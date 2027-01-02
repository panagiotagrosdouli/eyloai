// Two signed-in people, two browsers, one document. The database rules
// themselves are tested on PostgreSQL by npm run db:two-accounts.
import assert from 'node:assert/strict';
import { json, withEylo } from './fixtures/eylo-browser.mjs';

const shots = process.argv[2];
const ANNA = '00000000-0000-4000-8000-000000000001', BEN = '00000000-0000-4000-8000-000000000002';
await withEylo('shared', async ({ host, signIn }) => {
  const store = { documents: [], members: [], comments: [], versions: [], stale: 0 };
  const now = () => new Date().toISOString();
  const roleOf = (user, id) => store.documents.find(item => item.id === id)?.user_id === user ? 'owner' : store.members.find(item => item.document_id === id && item.user_id === user)?.role;
  const serve = user => (route, { url, body, method, wantsOne }) => {
    const name = url.pathname.split('/').at(-1);
    const refuse = code => json(route, { code, message: 'refused' }, 400);
    const pick = key => url.searchParams.get(key)?.replace(/^eq\./, '');
    if (name === 'create_shared_document') {
      const item = { id: crypto.randomUUID(), user_id: user, title: body.p_title, body: body.p_body, reference_papers: [], version: 1, updated_by: user, created_date: now(), updated_date: now() };
      store.documents.push(item); store.versions.push({ ...item, id: crypto.randomUUID(), document_id: item.id }); return json(route, item);
    }
    if (name === 'save_shared_document') {
      const item = store.documents.find(row => row.id === body.p_document_id);
      if (!['owner', 'editor'].includes(roleOf(user, item?.id))) return refuse('42501');
      if (item.version !== body.p_expected_version) { store.stale += 1; return refuse('40001'); }
      Object.assign(item, { title: body.p_title, body: body.p_body, reference_papers: body.p_references, version: item.version + 1, updated_by: user, updated_date: now() });
      store.versions.push({ ...item, id: crypto.randomUUID(), document_id: item.id, user_id: user, created_date: now() }); return json(route, { ...item });
    }
    if (name === 'share_document') { const existing = store.members.find(row => row.user_id === body.p_user_id); if (existing) existing.role = body.p_role; else store.members.push({ id: crypto.randomUUID(), document_id: body.p_document_id, user_id: body.p_user_id, role: body.p_role, created_date: now() }); return json(route, {}); }
    if (name === 'add_shared_document_comment') { const item = { id: crypto.randomUUID(), document_id: body.p_document_id, user_id: user, parent_id: body.p_parent_id, quote: body.p_quote, body: body.p_body, resolved_date: null, created_date: now() }; store.comments.push(item); return json(route, item); }
    if (name === 'resolve_shared_document_comment') { const item = store.comments.find(row => row.id === body.p_comment_id); item.resolved_date = body.p_resolved ? now() : null; return json(route, item); }
    const visible = item => Boolean(roleOf(user, item.document_id || item.id));
    if (name === 'shared_documents') return json(route, store.documents.filter(item => visible(item) && (!pick('id') || item.id === pick('id'))));
    if (name === 'shared_document_members') { if (method === 'DELETE') { store.members = store.members.filter(item => item.id !== pick('id')); return json(route, []); } return json(route, store.members.filter(visible)); }
    if (name === 'shared_document_comments') return json(route, store.comments.filter(visible));
    if (name === 'shared_document_versions') return json(route, store.versions.filter(item => visible(item) && (!pick('id') || item.id === pick('id'))).reverse());
    if (name === 'eylo_connections') return json(route, [{ user_id: ANNA, recipient_id: BEN }]);
    if (name === 'eylo_directory') return json(route, [{ user_id: ANNA, display_name: 'Anna' }, { user_id: BEN, display_name: 'Ben' }]);
    assert.ok(!wantsOne || true);
    return false;
  };
  const anna = await signIn({ user: { id: ANNA, email: 'anna@example.org' }, handle: serve(ANNA), tables: { saved_papers: [{ id: '1a2b3c4d-0000-4000-8000-000000000001', user_id: ANNA, data: { title: 'Sleep and memory', authors: 'Jane Smith', year: 2021, source: 'Example Journal' }, created_date: now(), updated_date: now() }] } });
  const ben = await signIn({ user: { id: BEN, email: 'ben@example.org' }, handle: serve(BEN), locale: 'el', width: 390 });
  await anna.page.goto(`${host}/shared`);
  await anna.page.getByRole('button', { name: 'New shared document' }).click();
  await anna.page.waitForURL(/\/shared\/.+/);
  const address = anna.page.url(), id = address.split('/').at(-1);
  const annaText = anna.page.getByLabel('Text (Markdown)'), benText = ben.page.getByLabel('Κείμενο (Markdown)');
  await ben.page.goto(address);
  await ben.page.getByText('Το έγγραφο δεν βρέθηκε ή δεν είναι κοινόχρηστο με εσένα.').waitFor();
  await anna.page.getByLabel('Title').fill('Our paper');
  await annaText.fill('Intro\n\nMethods\n\nResults');
  await anna.page.getByText('Saved', { exact: true }).waitFor();
  await anna.page.getByLabel('Connection').selectOption({ label: 'Ben' });
  await anna.page.getByLabel('Access', { exact: true }).selectOption('commenter');
  await anna.page.getByRole('button', { name: 'Add', exact: true }).click();
  await anna.page.getByRole('button', { name: 'Remove Ben' }).waitFor();

  await ben.page.goto(address);
  await benText.waitFor();
  assert.equal(await benText.getAttribute('readonly'), '', 'A commenter cannot type in the text');
  await benText.evaluate(element => element.setSelectionRange(7, 14));
  await ben.page.getByLabel('Νέο σχόλιο').fill('Ποια μέθοδος;');
  await ben.page.getByText('Για το «Methods»').waitFor();
  await ben.page.getByRole('button', { name: 'Σχολίασε' }).click();
  await anna.page.getByText('Ποια μέθοδος;').waitFor();
  await anna.page.getByLabel('Reply').fill('A cohort study.');
  await anna.page.getByRole('button', { name: 'Send' }).click();
  await ben.page.getByText('A cohort study.').waitFor();

  await anna.page.getByLabel('Access: Ben').selectOption('editor');
  await ben.page.waitForFunction(() => !document.querySelector('#shared-body').readOnly);
  // Both type at once, in different places.
  await Promise.all([annaText.fill('Intro by Anna\n\nMethods\n\nResults'), benText.fill('Intro\n\nMethods\n\nResults by Ben')]);
  const both = 'Intro by Anna\n\nMethods\n\nResults by Ben';
  await anna.page.waitForFunction(text => document.querySelector('#shared-body').value === text, both);
  await ben.page.waitForFunction(text => document.querySelector('#shared-body').value === text, both);
  assert.ok(store.stale >= 1, 'The second save was based on an older version');
  // Both change the same line.
  await Promise.all([annaText.fill(both.replace('Methods', 'Methods: cohort')), benText.fill(both.replace('Methods', 'Methods: trial'))]);
  for (const page of [anna.page, ben.page]) await page.waitForFunction(() => { const text = document.querySelector('#shared-body').value; return text.includes('Methods: cohort') && text.includes('Methods: trial'); });

  await annaText.evaluate(element => element.setSelectionRange(0, 0));
  await anna.page.getByRole('button', { name: 'Cite Sleep and memory' }).click();
  await ben.page.getByRole('region', { name: 'Παραπομπές και βιβλιογραφία' }).getByText('Smith, J. (2021). Sleep and memory.', { exact: false }).waitFor();
  if (shots) { await anna.page.evaluate(() => scrollTo(0, 0)); await anna.page.screenshot({ path: `${shots}/shared-1440.png` }); await ben.page.screenshot({ path: `${shots}/shared-390.png` }); }
  await anna.page.getByText('Saved', { exact: true }).waitFor();
  await anna.page.getByText('History', { exact: true }).click();
  await anna.page.getByRole('button', { name: 'Use this version' }).first().waitFor();
  assert.ok(await ben.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'No horizontal overflow');
  await anna.page.getByRole('button', { name: 'Remove Ben' }).click();
  await ben.page.getByRole('alert').getByText('Δεν έχεις πια πρόσβαση στο έγγραφο.').waitFor();
  assert.equal(store.documents.find(item => item.id === id).title, 'Our paper');
  assert.deepEqual([...anna.errors, ...ben.errors], []);
  console.log('PASS two people: roles, comments, simultaneous edits merged, shared references, access removed at once');
});
