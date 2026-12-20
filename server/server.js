// The island's server: the built page, its settings, tide predictions, and the hand-made layers kept in this repository.
//
// It collects nothing. Until 20 December 2026 it also polled a dozen feeds every fifteen minutes, scored and placed what
// it found with a model, and kept it in its own Mongo. All of that is done now by ontology.monster
// (github.com/anselm/ontology-scraper), which follows the island as one of its places; the page asks its public API
// directly (client/src/net.js). What stays here is what belongs to this place and nobody else's: the profile
// (places/<id>.json), the coastline, and the curated layers in data/.

import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FERRY_ROUTE, FERRIES, ISLAND, PLACES } from './gazetteer.js';
import { PLACE } from './place.js';
import { makeItem } from './schema.js';
import seeds from './sources/seeds.js';
import facts from './sources/facts.js';

function readJson(url, fallback) {
  try { return JSON.parse(readFileSync(new URL(url, import.meta.url), 'utf8')); }
  catch { return fallback; }
}

// The curated layers: cultural anchors (data/seeds.json) and the island almanac, lore and spots (data/claude-*.json,
// data/spots.json). Read once from the repository's own files; each must come with its point.
async function curated(log) {
  const out = [];
  for (const layer of [seeds, facts]) {
    try {
      for (const raw of await layer.fetch()) {
        const item = makeItem(raw);
        if (!item?.geo) continue;
        // the almanac reaches into the wider storyshed, but an entry written for another island is not this one's
        if (Math.abs(item.geo.lat - ISLAND.lat) > 0.6 || Math.abs(item.geo.lon - ISLAND.lon) > 0.9) continue;
        item.meta.category ??= 'culture';
        item.meta.importance ??= 0.6;
        if (!item.content.publishedAt) item.fetchedAt = null; // undated: the page shows no age for it
        out.push(item);
      }
    } catch (err) { log.warn(`[curated] ${layer.name}: ${err.message}`); }
  }
  return out;
}

export async function createServer({
  port = Number(process.env.PORT ?? 8000),
  host = '0.0.0.0',
  webDist = new URL('../client/dist', import.meta.url).pathname,
  logger = true,
} = {}) {
  const app = Fastify({ logger });
  const log = app.log;
  const layers = await curated(log);

  app.get('/api/health', async () => ({ ok: true, collects: false, curated: layers.length }));

  // client bootstrap: keys + world constants + deploy config stay server-side
  app.get('/api/config', async () => ({
    cesiumKey: process.env.CESIUM_KEY ?? null,
    island: ISLAND,
    places: PLACES,
    ferryRoute: FERRY_ROUTE,
    ferries: FERRIES,
    radioName: PLACE.radioName ?? null,
    radioStream: PLACE.radioStream ?? null,
    tideStation: PLACE.tideStation ?? null,
    // where the news, sightings, photographs and landmarks come from, and under which place id
    news: { from: process.env.NEWS_FROM ?? 'https://ontology.monster', place: process.env.NEWS_PLACE ?? PLACE.news ?? PLACE.id },
    perimeter: readJson('../data/perimeter.json', []), // real OSM coastlines
    ...readJson('../config.json', {}),                 // carve, exaggeration, overrides
  }));

  app.get('/api/curated', async () => layers);

  // tide predictions from the Canadian Hydrographic Service, hourly, kept for an hour
  const TIDE_STATION = PLACE.tideStation ?? null;
  let tideCache = { at: 0, data: null };
  app.get('/api/tides', async () => {
    if (!TIDE_STATION) return { station: null, points: [] };
    if (Date.now() - tideCache.at < 3600_000 && tideCache.data) return tideCache.data;
    try {
      const from = new Date(Date.now() - 3600_000).toISOString().slice(0, 13) + ':00:00Z';
      const to = new Date(Date.now() + 30 * 3600_000).toISOString().slice(0, 13) + ':00:00Z';
      const res = await fetch(
        `https://api-iwls.dfo-mpo.gc.ca/api/v1/stations/${TIDE_STATION}/data?time-series-code=wlp&from=${from}&to=${to}&resolution=SIXTY_MINUTES`,
        { headers: { 'User-Agent': 'island-viz/0.3' }, signal: AbortSignal.timeout(15000) },
      );
      const raw = await res.json();
      const series = raw.map((p) => ({ t: p.eventDate, v: p.value }));
      tideCache = { at: Date.now(), data: { ok: true, station: 'Whaletown', series } };
    } catch (err) {
      tideCache = { at: Date.now() - 3000_000, data: { ok: false, error: err.message } };
    }
    return tideCache.data;
  });

  if (existsSync(webDist)) {
    app.register(fastifyStatic, { root: resolve(webDist) });
    app.setNotFoundHandler((req, reply) => {
      if (req.method === 'GET' && !req.url.startsWith('/api')) return reply.sendFile('index.html');
      return reply.code(404).send({ error: 'not found' });
    });
  }

  await app.listen({ port, host });
  const actualPort = app.server.address().port;
  log.info(`${PLACE.island.name} up on :${actualPort} (${layers.length} curated; everything else is read from ${process.env.NEWS_FROM ?? 'https://ontology.monster'})`);
  return { app, port: actualPort, async close() { await app.close(); } };
}
