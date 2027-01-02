export const REMOTIVE_SOURCE_URL = 'https://remotive.com/remote-jobs/api';
const VALID_SNAPSHOT_SOURCES = new Set(['Remotive']);
const EUROPEAN_COUNTRIES = /\b(austria|belgium|bulgaria|croatia|cyprus|czechia|denmark|estonia|finland|france|germany|greece|hungary|iceland|ireland|italy|latvia|liechtenstein|lithuania|luxembourg|malta|netherlands|norway|poland|portugal|romania|serbia|slovakia|slovenia|spain|sweden|switzerland|ukraine|united kingdom|scotland|wales|england|northern ireland|paris|berlin|munich|rome|milan|madrid|barcelona|amsterdam|brussels|vienna|prague|dublin|lisbon|stockholm|oslo|copenhagen|helsinki|zurich|geneva)\b/i;

const NAMED_ENTITIES = {
  mdash: '—', ndash: '–', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
  hellip: '…', bull: '•', middot: '·', sect: '§', euro: '€', pound: '£', reg: '®', trade: '™', copy: '©',
};

export function plainText(value = '') {
  return String(value)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&([a-z]+);/g, (entity, name) => NAMED_ENTITIES[name] || entity)
    .replace(/&#(\d+);/g, (_, number) => {
      const codePoint = Number(number);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, number) => {
      const codePoint = parseInt(number, 16);
      return codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : ' ';
    })
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function safeRemotivePostingUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password
      && ['remotive.com', 'www.remotive.com'].includes(url.hostname.toLowerCase())
      ? String(value).trim()
      : '';
  } catch {
    return '';
  }
}

export function classifyRemotiveLocation(value) {
  const location = plainText(value).trim();
  const normalized = location.toLowerCase();
  const worldwide = /\b(worldwide|global(?:ly)?|anywhere(?: in the world)?|all countries)\b/i.test(normalized);
  const europe = /\b(europe|european|emea|eu|eea|uk|united kingdom|ireland)\b/i.test(normalized)
    || EUROPEAN_COUNTRIES.test(normalized);
  const usa = /\b(usa|u\.?s\.?a?\.?|united states|us timezones?|u\.?s\.? timezones?)\b/i.test(normalized);
  const other = /\b(canada|latam|latin america|south america|central america|apac|asia|australia|africa|middle east|mexico|singapore)\b/i.test(normalized);
  const eligibleRegions = worldwide ? ['europe', 'usa', 'other'] : [
    ...(europe ? ['europe'] : []),
    ...(usa ? ['usa'] : []),
    ...(other ? ['other'] : []),
  ];
  return {
    location_scope: worldwide ? 'worldwide' : location ? (eligibleRegions.length ? 'restricted' : 'unspecified') : 'unspecified',
    eligible_regions: eligibleRegions,
  };
}

function amountTokens(value) {
  return (String(value || '').match(/(?:[$€£]\s?\d[\d,.]*(?:\s?(?:k|m|thousand|million))?|\b\d[\d,.]*\s?(?:usd|eur|gbp|per\s+(?:hour|month|year)|\/\s?(?:hour|month|year)))/gi) || [])
    .map(token => token.toLowerCase().replace(/\s+/g, ''));
}

export function remotiveReviewFlags(job) {
  const flags = [];
  const description = String(job.description || '');
  const positivePaymentText = description.replace(/\b(?:no|never|without|do not require|don't require|does not require|doesn't require)\s+(?:any\s+)?(?:application|registration|processing|training|equipment|placement|background check|certification)?\s*fees?\b/gi, ' ');
  if (/\b(?:application|registration|processing|training|equipment|placement|background check|certification)\s+fee\b|\bfee\b.{0,80}\b(?:apply|application|candidate|interview)\b|\b(?:pay|payment|deposit).{0,80}\b(?:to apply|before (?:an? )?interview|application)\b/i.test(positivePaymentText)) {
    flags.push('applicant_payment');
  }

  const salaryAmounts = amountTokens(job.salary);
  const descriptionAmounts = amountTokens(description);
  if (salaryAmounts.length && descriptionAmounts.length && salaryAmounts.some(amount => !descriptionAmounts.includes(amount))) {
    flags.push('salary_description_mismatch');
  }

  const titleClaimsUsa = /\b(?:usa|u\.?s\.?a?\.?|united states|us remote)\b/i.test(job.title || '');
  const titleClaimsEurope = /\b(?:europe|european|uk|united kingdom)\b/i.test(job.title || '');
  const location = classifyRemotiveLocation(job.country);
  if ((titleClaimsUsa && location.eligible_regions.includes('europe') && !location.eligible_regions.includes('usa'))
    || (titleClaimsEurope && location.eligible_regions.includes('usa') && !location.eligible_regions.includes('europe'))) {
    flags.push('location_description_mismatch');
  }
  return flags;
}

export function isCareerDeadlineExpired(value, now = Date.now()) {
  if (!value) return false;
  const timestamp = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? Date.parse(`${value}T23:59:59.999Z`)
    : Date.parse(value);
  return Number.isFinite(timestamp) && timestamp < now;
}

function completeness(item) {
  return ['organization', 'country', 'description', 'salary', 'category', 'job_type', 'published_at', 'deadline']
    .reduce((score, key) => score + (item[key] ? 1 : 0), 0);
}

function compareText(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

export function deduplicateRemotiveItems(items) {
  const chosen = new Map();
  for (const item of items) {
    const current = chosen.get(item.id);
    if (!current) {
      chosen.set(item.id, item);
      continue;
    }
    const itemDate = Date.parse(item.published_at || '') || 0;
    const currentDate = Date.parse(current.published_at || '') || 0;
    const wins = itemDate > currentDate
      || (itemDate === currentDate && completeness(item) > completeness(current))
      || (itemDate === currentDate && completeness(item) === completeness(current)
        && compareText(JSON.stringify(item), JSON.stringify(current)) < 0);
    if (wins) chosen.set(item.id, item);
  }
  return [...chosen.values()].sort((left, right) => {
    const dateDifference = (Date.parse(right.published_at || '') || 0) - (Date.parse(left.published_at || '') || 0);
    return dateDifference || compareText(left.id, right.id);
  });
}

export function normalizeRemotiveItem(raw, { now = Date.now(), providerShape = false } = {}) {
  const sourceUrl = safeRemotivePostingUrl(raw?.source_url || raw?.url);
  const title = plainText(raw?.title || '').slice(0, 240);
  const providerId = String(raw?.id ?? '').trim();
  if (!sourceUrl || !title || !providerId) return null;

  const country = plainText(raw?.country ?? raw?.candidate_required_location ?? '').slice(0, 180);
  const item = {
    id: providerId.startsWith('remotive-') ? providerId : `remotive-${providerId}`,
    title,
    organization: plainText(raw?.organization ?? raw?.company_name ?? '').slice(0, 180),
    country,
    description: plainText(raw?.description || '').slice(0, 1200),
    salary: plainText(raw?.salary || '').slice(0, 120),
    category: plainText(raw?.category || '').slice(0, 100),
    job_type: plainText(raw?.job_type ?? raw?.employment_type ?? '').slice(0, 60),
    published_at: String(raw?.published_at ?? raw?.publication_date ?? '').slice(0, 40),
    deadline: String(raw?.deadline ?? raw?.application_deadline ?? '').slice(0, 40),
    source: 'Remotive',
    source_url: sourceUrl,
    work_arrangement: 'Remote',
    review_flags: [],
    ...classifyRemotiveLocation(country),
  };
  if (isCareerDeadlineExpired(item.deadline, now)) return null;
  item.review_flags = remotiveReviewFlags(item);
  if (providerShape) item.id = `remotive-${providerId}`;
  return item;
}

export function normalizeRemotivePayload(payload, retrievedAt = new Date().toISOString(), now = Date.now()) {
  if (!Array.isArray(payload?.jobs)) throw new Error('Remotive returned an invalid jobs payload.');
  const items = deduplicateRemotiveItems(payload.jobs
    .map(job => normalizeRemotiveItem(job, { now, providerShape: true }))
    .filter(Boolean));
  if (!items.length) throw new Error('Remotive returned no usable listings; preserving the previous snapshot.');
  const snapshot = {
    schemaVersion: 1,
    source: 'Remotive',
    source_url: REMOTIVE_SOURCE_URL,
    retrieved_at: retrievedAt,
    provider_delay_hours: 24,
    items,
  };
  validateRemotiveSnapshot(snapshot, { now });
  return snapshot;
}

export function validateRemotiveSnapshot(snapshot, { now = Date.now() } = {}) {
  const retrieved = Date.parse(snapshot?.retrieved_at || '');
  if (!VALID_SNAPSHOT_SOURCES.has(snapshot?.source) || !Array.isArray(snapshot?.items)
    || !Number.isFinite(retrieved) || retrieved > now + 5 * 60 * 1000
    || !Number.isFinite(snapshot?.provider_delay_hours) || snapshot.provider_delay_hours < 0) {
    throw new Error('Remotive snapshot is invalid.');
  }
  if (snapshot.schemaVersion !== undefined && snapshot.schemaVersion !== 1) {
    throw new Error('Remotive snapshot schema version is unsupported.');
  }
  if (!safeRemotivePostingUrl(snapshot.source_url) || !snapshot.items.length) {
    throw new Error('Remotive snapshot has no usable listings.');
  }
  const ids = new Set();
  for (const item of snapshot.items) {
    if (!item || typeof item !== 'object' || Array.isArray(item)
      || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)
      || typeof item.title !== 'string' || !item.title.trim()
      || (item.salary !== undefined && typeof item.salary !== 'string')
      || (item.job_type !== undefined && typeof item.job_type !== 'string')
      || typeof item.country !== 'string' || typeof item.source !== 'string'
      || item.source !== 'Remotive' || !safeRemotivePostingUrl(item.source_url)
      || (item.deadline && isCareerDeadlineExpired(item.deadline, now))) {
      throw new Error('Remotive snapshot contains an invalid or duplicate listing.');
    }
    ids.add(item.id);
  }
  return snapshot;
}

export function parseRemotiveSnapshot(text, options) {
  if (typeof text !== 'string' || /^(?:<{7}|={7}|>{7})/m.test(text)) {
    throw new Error('Remotive snapshot contains Git merge conflict markers.');
  }
  let snapshot;
  try {
    snapshot = JSON.parse(text);
  } catch {
    throw new Error('Remotive snapshot is malformed JSON.');
  }
  if (!VALID_SNAPSHOT_SOURCES.has(snapshot?.source) || !Array.isArray(snapshot?.items)) {
    throw new Error('Remotive snapshot is invalid.');
  }
  snapshot = {
    ...snapshot,
    source_url: snapshot.source_url || REMOTIVE_SOURCE_URL,
    provider_delay_hours: snapshot.provider_delay_hours ?? 24,
  };
  const items = deduplicateRemotiveItems(snapshot.items
    .map(item => normalizeRemotiveItem(item, options))
    .filter(Boolean));
  return validateRemotiveSnapshot({ ...snapshot, items }, options);
}

export function remotiveSnapshotAgeHours(retrievedAt, now = Date.now()) {
  const timestamp = Date.parse(retrievedAt || '');
  return Number.isFinite(timestamp) ? Math.max(0, (now - timestamp) / 3600000) : null;
}

export function filterCareerItemsByRegion(items, region) {
  if (!region) return items;
  return items.filter(item => {
    const geography = item.location_scope
      ? { location_scope: item.location_scope, eligible_regions: item.eligible_regions }
      : classifyRemotiveLocation(item.country);
    return geography.location_scope === 'worldwide'
      || (Array.isArray(geography.eligible_regions) && geography.eligible_regions.includes(region));
  });
}
