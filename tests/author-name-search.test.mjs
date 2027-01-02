import test from 'node:test';
import assert from 'node:assert/strict';
import { authorSearchParams } from '../src/lib/author-name-search.mjs';

test('a Latin name searches author names, not affiliations', () => {
  assert.deepEqual(authorSearchParams('Curie'), { filter: 'display_name.search:Curie' });
  assert.deepEqual(authorSearchParams('Curie, M|x', 'FR'), { filter: 'display_name.search:Curie M x,last_known_institutions.country_code:FR' });
  assert.deepEqual(authorSearchParams('José Müller'), { filter: 'display_name.search:José Müller' });
});
test('other scripts keep the general search with alternative spellings', () => {
  assert.deepEqual(authorSearchParams('Παπανικολάου', 'GR'), { search: 'Παπανικολάου', filter: 'last_known_institutions.country_code:GR' });
});
