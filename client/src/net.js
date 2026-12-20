// Where the page's contents come from.
//
// Same origin: /api/config (the island's profile and keys) and /api/curated (the hand-made layers kept in this
// repository). Everything gathered from the world, the news, wildlife sightings, photographs, landmarks and posts, is
// read from ontology.monster's public API (https://ontology.monster/developers), which follows the island as one of
// its places. This page's own server collects nothing (since 20 December 2026).
//
// What comes back is turned into the item shape the cards draw:
//   { id, source: { adapter, url, author }, content: { title, summary, image, link, publishedAt },
//     geo: { lat, lon, place, method }, meta: { category, importance, topics, tier } }
// Only what has a point becomes a card. A fact without one is still in the issues list.
//   ?news-from=<address> asks another copy of the service; ?news=0 leaves it out.

const EVERY_MS = 15 * 60 * 1000;
// an address from elsewhere goes into the page's markup, so it must be a plain web address
const web = (u) => (typeof u === 'string' && /^https?:\/\/[^\s"'<>]+$/.test(u) ? u : null);
const short = (s, n) => (s && s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s || '');

// ---- one item from each kind of thing the service gives ----
const MEDIA_CATEGORY = { sighting: 'wildlife', photo: 'photo', post: 'community' };
function fromMedia(m) {
  if (m.lat == null || m.lon == null) return null;
  const ground = m.via === 'osm'; // everyday places are wayfinding, pinned to the ground
  const category = m.kind === 'landmark'
    ? (['culture', 'marine'].includes(m.topics?.[0]) ? m.topics[0] : 'reference')
    : MEDIA_CATEGORY[m.kind] ?? 'photo';
  let importance = { inaturalist: 0.45, flickr: 0.4, openverse: 0.3, commons: 0.35, wikipedia: 0.5, osm: 0.3, mastodon: 0.45 }[m.via] ?? 0.4;
  if (m.via === 'inaturalist' || m.via === 'wikipedia' || m.via === 'flickr') {
    if (m.image) importance += 0.08;
    if ((m.summary ?? '').length > 300) importance += 0.07;
    if (/research-grade/i.test(m.summary ?? '')) importance += 0.1;
  }
  return {
    id: `media:${m.id}`, kind: 'item',
    source: { adapter: m.via, url: m.url, author: m.author },
    content: { title: m.title, summary: m.summary, image: web(m.image), link: web(m.url) ?? '#', publishedAt: m.published },
    geo: { lat: m.lat, lon: m.lon, place: m.place, method: m.placed === 'source' ? 'exact' : 'gazetteer' },
    meta: { category, importance: Math.min(1, importance), topics: m.topics ?? [], tier: ground ? 'ground' : 'float' },
  };
}

// A fact is one thing a source said, with the date and place the text gave. It means "this source said this".
function fromFact(f) {
  if (f.lat == null || f.lon == null) return null;
  const text = `${f.headline ?? ''} ${f.claim}`;
  const category = f.kind === 'event' ? 'event' : /ferry|sailing|marina|harbour|harbor|vessel|boat|tide/i.test(text) ? 'marine' : 'news';
  let importance = 0.65;
  if (f.kind === 'hazard' || f.kind === 'incident' || /fire|emergency|rescue|storm|cancel|earthquake|evacuat/i.test(text)) importance += 0.2;
  return {
    id: `fact:${f.id}`, kind: 'item',
    source: { adapter: 'ontology.monster', url: f.url, author: f.source || null },
    content: {
      title: f.headline || short(f.claim, 110),
      summary: [f.claim, f.quote ? `“${short(f.quote, 260)}”` : null, f.title ? `From: ${f.title}` : null].filter(Boolean).join(' '),
      image: null, link: web(f.url) ?? '#', publishedAt: f.published,
    },
    geo: { lat: f.lat, lon: f.lon, place: f.place, method: 'gazetteer' },
    meta: { category, importance: Math.min(1, importance), topics: [f.kind, ...(f.who ?? [])].filter(Boolean).slice(0, 6), tier: 'float' },
  };
}

export async function connect({ onItem, onIssues = () => {}, onState = () => {} }) {
  const config = await (await fetch('/api/config')).json();
  const params = new URLSearchParams(location.search);
  const from = (params.get('news-from') || config.news?.from || 'https://ontology.monster').replace(/\/$/, '');
  const place = config.news?.place;
  const give = (item) => { if (item) onItem(item); };

  fetch('/api/curated').then((r) => r.json()).then((list) => list.forEach(give)).catch(() => {});

  const ask = async (what) => {
    const r = await fetch(`${from}/api/v1/places/${place}/${what}`);
    if (!r.ok) throw new Error(`${what}: ${r.status}`);
    return r.json();
  };
  async function load() {
    // each request stands alone: one failing leaves the others on the page
    const jobs = [
      ask('facts?placed=1&limit=600').then((r) => r.data.map(fromFact).forEach(give)),
      ask('media?kind=sighting&placed=1&limit=500').then((r) => r.data.map(fromMedia).forEach(give)),
      ask('media?kind=photo&placed=1&limit=200').then((r) => r.data.map(fromMedia).forEach(give)),
      ask('media?kind=landmark&placed=1&limit=400').then((r) => r.data.map(fromMedia).forEach(give)),
      ask('media?kind=post&placed=1&limit=50').then((r) => r.data.map(fromMedia).forEach(give)),
      ask('issues').then((r) => onIssues(r.data, r.meta?.read ?? null)),
    ];
    const done = await Promise.allSettled(jobs);
    const failed = done.filter((d) => d.status === 'rejected');
    for (const f of failed) console.warn(`[news] ${f.reason?.message ?? f.reason}`);
    onState({ ok: failed.length < jobs.length, failed: failed.length, from });
  }
  if (place && params.get('news') !== '0') { load(); setInterval(load, EVERY_MS); }

  return { config, from };
}
