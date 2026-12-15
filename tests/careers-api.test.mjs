import test from 'node:test';
import assert from 'node:assert/strict';

import { broaderCareerSearchTerm, combineCareerSearchResults, filterCareerItemsByRegion, filterCareerListings, normalizeRemotiveSnapshot, rankCareers } from '../src/lib/careers-api.js';

test('browser Remotive snapshots keep only safe source-linked roles', () => {
  const snapshot = normalizeRemotiveSnapshot({
    source: 'Remotive',
    retrieved_at: '2026-11-07T00:00:00.000Z',
    items: [
      {
        id: 'remotive-42',
        title: '<h2>Research data scientist</h2>',
        organization: '<b>Example Lab</b>',
        country: 'Worldwide',
        description: '<p>Build careful models.</p>',
        source_url: 'https://remotive.com/remote-jobs/data/role-42',
      },
      {
        id: 'bad-link',
        title: 'Untrusted role',
        source_url: 'https://example.org/jobs/1',
      },
    ],
  });

  assert.equal(snapshot.items.length, 1);
  assert.equal(snapshot.items[0].source, 'Remotive');
  assert.equal(snapshot.items[0].title, 'Research data scientist');
  assert.equal(snapshot.items[0].organization, 'Example Lab');
  assert.equal(snapshot.items[0].description, 'Build careful models.');
  assert.equal(snapshot.items[0].source_url, 'https://remotive.com/remote-jobs/data/role-42');
  assert.equal(snapshot.retrieved_at, '2026-11-07T00:00:00.000Z');
});

test('browser Remotive snapshots reject malformed or unusable data', () => {
  assert.throws(() => normalizeRemotiveSnapshot({ source: 'other', items: [], retrieved_at: 'x' }), /invalid/);
  assert.throws(() => normalizeRemotiveSnapshot({
    source: 'Remotive',
    retrieved_at: '2026-11-07T00:00:00.000Z',
    items: [{ id: 'no-link', title: 'No trusted source', source_url: 'https://example.org/job' }],
  }), /no usable listings/);
});

test('browser snapshot normalization preserves salary, employment, publication, deadline and attribution fields', () => {
  const snapshot = normalizeRemotiveSnapshot({
    source: 'Remotive',
    source_url: 'https://remotive.com/remote-jobs/api',
    provider_delay_hours: 24,
    retrieved_at: '2026-12-01T23:51:09.167Z',
    items: [{
      id: 'remotive-42', title: 'Analyst', country: 'Europe', salary: '€48k–€55k', job_type: 'contract',
      category: 'Research', published_at: '2026-11-29T10:00:00', deadline: '',
      source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/research/role-42',
    }],
  });
  assert.equal(snapshot.items[0].salary, '€48k–€55k');
  assert.equal(snapshot.items[0].job_type, 'contract');
  assert.equal(snapshot.items[0].category, 'Research');
  assert.equal(snapshot.items[0].published_at, '2026-11-29T10:00:00');
  assert.equal(snapshot.items[0].deadline, '');
  assert.equal(snapshot.items[0].source_url, 'https://remotive.com/remote-jobs/research/role-42');
});

test('duplicate snapshot IDs are reconciled and stale snapshots are marked with their original age', () => {
  const snapshot = normalizeRemotiveSnapshot({
    source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
    retrieved_at: '2026-11-01T00:00:00.000Z',
    items: [
      { id: 'remotive-4', title: 'Role', country: 'Worldwide', salary: '', job_type: '', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/role/4' },
      { id: 'remotive-4', title: 'Role', country: 'Worldwide', salary: '$70,000', job_type: 'full_time', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/role/4' },
    ],
  });
  assert.equal(snapshot.items.length, 1);
  assert.equal(snapshot.items[0].salary, '$70,000');
  assert.equal(snapshot.items[0].snapshot_is_stale, true);
  assert.ok(snapshot.age_hours > 48);
});

test('newest successful Remotive snapshot wins over a stale API cache', async () => {
  const { loadGeneralCareerListings } = await import('../src/lib/careers-api.js');
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes('raw.githubusercontent.com')) return {
      ok: true,
      json: async () => ({ source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
        retrieved_at: '2026-12-01T23:51:09.167Z', items: [{ id: 'remotive-new', title: 'Current role', country: 'Worldwide', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/current/1' }] }),
    };
    return {
      ok: true,
      json: async () => ({ items: [{ id: 'remotive-old', title: 'Old role', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/old/2' }],
        retrieved_at: '2026-12-01T00:00:00.000Z', remotive_snapshot_retrieved_at: '2026-11-30T00:00:00.000Z', failed_sources: [] }),
    };
  };
  try {
    const result = await loadGeneralCareerListings();
    assert.deepEqual(result.items.filter(item => item.source === 'Remotive').map(item => item.id), ['remotive-new']);
    assert.equal(result.remotive_snapshot_retrieved_at, '2026-12-01T23:51:09.167Z');
  } finally { globalThis.fetch = previousFetch; }
});

test('browser keeps the last valid snapshot on API failure and discloses its age', async () => {
  const { loadGeneralCareerListings } = await import('../src/lib/careers-api.js');
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => {
    if (String(url).includes('raw.githubusercontent.com')) return {
      ok: true,
      json: async () => ({ source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
        retrieved_at: '2026-11-01T00:00:00.000Z', items: [{ id: 'remotive-last', title: 'Last valid role', country: 'Worldwide', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/last/1' }] }),
    };
    throw new Error('general API unavailable');
  };
  try {
    const result = await loadGeneralCareerListings();
    assert.equal(result.items[0].id, 'remotive-last');
    assert.ok(result.remotive_snapshot_age_hours > 48);
    assert.equal(result.remotive_snapshot_is_stale, true);
    assert.deepEqual(result.failed_sources, ['General listings']);
  } finally { globalThis.fetch = previousFetch; }
});

test('European eligibility excludes USA-only remote jobs and retains worldwide or Europe-scoped jobs', () => {
  const listings = normalizeRemotiveSnapshot({
    source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
    retrieved_at: new Date().toISOString(),
    items: [
      { id: 'remotive-us', title: 'US role', country: 'USA', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/us/1' },
      { id: 'remotive-world', title: 'Global role', country: 'Worldwide', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/global/2' },
      { id: 'remotive-eu', title: 'EU role', country: 'Europe, European timezones', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/eu/3' },
      { id: 'remotive-unknown', title: 'Unknown role', country: '', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/unknown/4' },
    ],
  });
  assert.deepEqual(filterCareerItemsByRegion(listings.items, 'europe').map(item => item.id), ['remotive-eu', 'remotive-world']);
  assert.deepEqual(filterCareerItemsByRegion(listings.items, 'usa').map(item => item.id), ['remotive-us', 'remotive-world']);
  assert.deepEqual(filterCareerItemsByRegion([
    { id: 'euraxess-fr', country: 'France', source: 'EURAXESS' },
    { id: 'euraxess-us', country: 'United States', source: 'EURAXESS' },
  ], 'europe').map(item => item.id), ['euraxess-fr']);
  assert.equal(listings.items.find(item => item.id === 'remotive-us').location_scope, 'restricted');
  assert.equal(listings.items.find(item => item.id === 'remotive-world').location_scope, 'worldwide');
  assert.deepEqual(listings.items.find(item => item.id === 'remotive-unknown').eligible_regions, []);
});

test('ambiguous America labels never imply USA eligibility', () => {
  const listings = normalizeRemotiveSnapshot({
    source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
    retrieved_at: new Date().toISOString(),
    items: [
      { id: 'remotive-latin', title: 'Latin America role', country: 'Latin America', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/latin/1' },
      { id: 'remotive-south', title: 'South America role', country: 'South America', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/south/2' },
      { id: 'remotive-central', title: 'Central America role', country: 'Central America', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/central/3' },
      { id: 'remotive-north', title: 'North America role', country: 'North America', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/north/4' },
      { id: 'remotive-americas', title: 'Americas role', country: 'Americas', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/americas/5' },
      { id: 'remotive-us', title: 'USA role', country: 'United States', source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/us/6' },
    ],
  });

  assert.deepEqual(filterCareerItemsByRegion(listings.items, 'usa').map(item => item.id), ['remotive-us']);
  assert.deepEqual(filterCareerItemsByRegion(listings.items, 'europe'), []);
  assert.deepEqual(filterCareerItemsByRegion(listings.items, 'other').map(item => item.id), [
    'remotive-central', 'remotive-latin', 'remotive-south',
  ]);
  assert.deepEqual(listings.items.find(item => item.id === 'remotive-north').eligible_regions, []);
  assert.deepEqual(listings.items.find(item => item.id === 'remotive-americas').eligible_regions, []);
});

test('listing review flags identify applicant payments and salary/location conflicts', () => {
  const snapshot = normalizeRemotiveSnapshot({
    source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
    retrieved_at: new Date().toISOString(),
    items: [{ id: 'remotive-flagged', title: 'US Remote Analyst', country: 'Europe only', salary: '$90,000',
      description: 'Pay an application fee before interview. Salary range is €45,000.',
      source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/flagged/1' }],
  });
  assert.deepEqual(snapshot.items[0].review_flags.sort(), ['applicant_payment', 'location_description_mismatch', 'salary_description_mismatch'].sort());

  const noFee = normalizeRemotiveSnapshot({
    source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/api', provider_delay_hours: 24,
    retrieved_at: new Date().toISOString(),
    items: [{ id: 'remotive-no-fee', title: 'Analyst', country: 'Worldwide', description: 'No application fee is required.',
      source: 'Remotive', source_url: 'https://remotive.com/remote-jobs/no-fee/2' }],
  });
  assert.deepEqual(noFee.items[0].review_flags, []);
});

test('career search excludes weak description-only hits and ranks exact role titles first', () => {
  const listings = [
    {
      title: 'Strategic Account Executive Enterprise - DACH',
      organization: 'Malt',
      country: 'Munich',
      description: 'A freelance marketplace connecting freelancers with companies.',
    },
    {
      title: 'Freelance Writer',
      organization: 'IAPWE',
      country: 'Worldwide',
      description: 'Create articles and blog posts.',
    },
    {
      title: 'Freelance Copywriter',
      organization: 'Coalition Technologies',
      country: 'Worldwide',
      description: 'Write research-backed copy for client websites.',
    },
  ];

  const filtered = filterCareerListings(listings, 'Freelance Writer');
  assert.deepEqual(filtered.map(item => item.title), ['Freelance Writer', 'Freelance Copywriter']);
  const ranked = rankCareers(filtered, '', 'Freelance Writer');
  assert.equal(ranked[0].title, 'Freelance Writer');
  assert.equal(ranked[0].query_score, 100);
});

test('multi-term research job searches require both concepts and match AI as a word', () => {
  const listings = [
    { title: 'Postdoctoral researcher in AI', description: 'Develop machine learning methods.' },
    { title: 'Postdoctoral fellow in human-agent systems', description: 'Research artificial intelligence for public health.' },
    { title: 'Postdoctoral scholarship in human-agent collaboration', description: 'Artificial Intelligent Agents support older adults.' },
    { title: 'AI product manager', description: 'Lead product work at a technology company.' },
    { title: 'Postdoctoral researcher in biology', description: 'Study biological systems.' },
    { title: 'Paid communications assistant', description: 'Coordinate outreach and content.' },
  ];

  assert.deepEqual(
    filterCareerListings(listings, 'postdoctoral AI').map(item => item.title),
    ['Postdoctoral researcher in AI', 'Postdoctoral fellow in human-agent systems', 'Postdoctoral scholarship in human-agent collaboration'],
  );
  assert.deepEqual(filterCareerListings(listings, 'AI').map(item => item.title), [
    'Postdoctoral researcher in AI',
    'Postdoctoral fellow in human-agent systems',
    'Postdoctoral scholarship in human-agent collaboration',
    'AI product manager',
  ]);
});

test('all job sources use the same relevance filter before display', () => {
  const results = combineCareerSearchResults(
    [
      { title: 'Postdoctoral researcher in molecular biology', description: 'Research role in a laboratory.' },
      { title: 'Postdoctoral researcher in AI', description: 'Research role in artificial intelligence.' },
    ],
    [{ title: 'AI product manager', description: 'Product leadership role.' }],
    'postdoctoral AI',
  );

  assert.deepEqual(results.map(item => item.title), ['Postdoctoral researcher in AI']);
});

test('multi-term career searches can broaden the source query while retaining the full local query', () => {
  assert.equal(broaderCareerSearchTerm('postdoctoral AI'), 'postdoctoral');
  assert.equal(broaderCareerSearchTerm('public health research'), 'public');
  assert.equal(broaderCareerSearchTerm('postdoctoral'), '');
});

test('career results continue to sort by local CV overlap when a CV is available', () => {
  const ranked = rankCareers([
    { title: 'Research writer', organization: '', country: '', description: 'science statistics' },
    { title: 'Sales manager', organization: '', country: '', description: 'pipeline accounts' },
  ], 'science statistics', 'Research writer');
  assert.equal(ranked[0].title, 'Research writer');
  assert.equal(ranked[0].match_score, 100);
});


test('valid browser snapshot is retained when newer API metadata has no Remotive listings', async () => {
  const { loadGeneralCareerListings } = await import('../src/lib/careers-api.js');
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async url => ({ ok: true, json: async () => String(url).includes('raw.githubusercontent.com')
    ? { source: 'Remotive', retrieved_at: '2026-11-01T00:00:00.000Z', items: [{ id: 'remotive-fallback', title: 'Fallback role', country: 'Worldwide', source_url: 'https://remotive.com/remote-jobs/role/42' }] }
    : { items: [{ id: 'general-1', title: 'Other role', source: 'Other' }], remotive_snapshot_retrieved_at: '2026-11-02T00:00:00.000Z', failed_sources: ['Remotive'] }
  });
  try {
    const result = await loadGeneralCareerListings();
    assert.deepEqual(result.items.map(item => item.id), ['general-1', 'remotive-fallback']);
    assert.equal(result.remotive_snapshot_retrieved_at, '2026-11-01T00:00:00.000Z');
    assert.equal(result.remotive_snapshot_is_stale, true);
    assert.equal(result.failed_sources.includes('Remotive'), false);
  } finally { globalThis.fetch = previousFetch; }
});
