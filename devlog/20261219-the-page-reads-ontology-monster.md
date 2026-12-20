# The page reads ontology.monster and collects nothing

19 December 2026 (20 December UTC). Anselm, in the inhaler room: "goal being to have cortes and saltspring not do any
aggregation themselves. this should finalize all parties relying on ontology.monster - and make ontology.monster the
sole aggregator in our fleet." The work was done by Claude (Fable 5.2) in the inhaler room's session on canada1; the
service side is in `anselm/ontology-scraper`, devlog `20261219-the-islands-read-from-here.md`.

## What was found first

The page's own collecting had been failing quietly. The model pass that placed, categorised and scored news logged
`401 invalid x-api-key` on every round, so of 5,716 items none had been placed by a model and 726 sat at a random point
on the island. Salt Spring Exchange answered 403, Reddit 403, Wikipedia 429. 4,734 of the items were iNaturalist
sightings, which arrive with their own point and picture and were fine.

## What changed

- `server/`: the scheduler, the twelve source adapters, the enrichment, the de-duplication, the store and the bus are
  removed, with Mongo, the Anthropic SDK and socket.io. The server serves the page, `/api/config`, `/api/tides` and
  `/api/curated`.
- `client/src/net.js` asks ontology.monster for the place's facts, media and issues and turns them into the cards'
  item shape, every fifteen minutes. `client/src/issues.js` is a new sheet, "issues", listing what the island is
  dealing with and the claims behind each.
- `docker-compose.yml` has one service. The old Mongo container is stopped by `--remove-orphans`; its volume is left.

## What is different on the page

- News cards are facts: one thing one source said, with the sentence it rests on, where the old card was an article's
  headline. A fact is drawn only when the text names a mapped place (105 of 418 on the first evening). Nothing is put at
  a made-up point any more. The rest are reached through the issues sheet.
- Everything the page had gathered that came with a real point or matched a place name was carried across to the
  service: 5,137 sightings, photographs, landmarks and posts. Photographs that had only a scattered point lost it.
- Categories and importance are worked out in `net.js` from the kind of thing and its source, by the rules the old
  enrichment used when its model was unavailable.
- The curated layers in `data/` are Cortes's (this is a fork) and fall outside this island, so `/api/curated` is empty
  here. They were never visible on this page.
- The health check says `collects: false` and no longer counts items.

## Checked

Run locally against the live service and opened by screenshot (`artifacts/ss-day2.png`, `artifacts/ss-issues.png`):
the island with news, event and wildlife cards, and the issues sheet with 13 issues. Then deployed and looked at again.
