# weRev — OurVoice · Nigerian Citizen Election Monitor

Telegram bot: [@Ourvotesmustcount_bot](https://t.me/Ourvotesmustcount_bot) · Live: https://ourvoice-omega.vercel.app

**Unofficial Citizen-Monitored Results · Powered by Official INEC Directory.** This is a citizen tool for reporting polling-unit (PU) results with photo and video evidence for Nigeria's 2027 general elections. Presidential and National Assembly elections are on 16 January 2027; governorship elections are on 6 February 2027.

**There is no mock data.** Every PU starts at 0 citizen-reported votes, with the status *Awaiting Election Day Reports*. There are 0 survey responses. Parties, candidates and the PU directory come only from official INEC publications.

- **Public Web Portal** (`/`) shows:
  - a real geographic SVG map of the 36 states and the FCT, with zone filter, reporting and leading-party fills, and telemetry tooltips;
  - the official INEC candidate lists for each race;
  - a directory of the 22 INEC-registered parties with their official logos;
  - a drill-down from state to LGA, ward and polling unit, plus the PU evidence drawer.
- **Telegram Mini App** (`/miniapp`) guides a citizen through 4 steps:
  1. Find the nearest INEC PU using GPS and the real INEC coordinates, or pick it manually from the INEC directory.
  2. Enter the announced count against the official INEC ballot for the race.
  3. Attach a 10-second video and a Form EC8A photo.
  4. Get a consensus receipt.

## Data sources (retrieved 17 Dec 2026)

| Data | Source | Repo |
| --- | --- | --- |
| 22 registered parties, chairmen, secretaries, HQ addresses, official logos | https://inecnigeria.org/parties | `data/inec/parties.json`, `public/logos/` |
| Presidential candidates (final list) | https://inecnigeria.org/press/updated-list-of-candidates-for-2027-presidential-election | `data/inec/candidates.json` |
| Governorship candidates (final list, 28 states) | https://inecnigeria.org/press/updated-final-list-of-candidates-for-2027-governorship-election | 〃 |
| Senate candidates (109 districts) | https://inecnigeria.org/press/updated-list-of-candidates-for-2027-senatorial-district-elections | 〃 |
| House of Reps candidates (350 constituencies; Niger State pending) | https://inecnigeria.org/press/updated-list-of-candidates-for-jan-2027-national-assembly-elections | 〃 |
| States → 774 LGAs → 8,838 wards → 177,299 PUs (INEC delimitation codes) | INEC CVR public API https://cvr.inecnigeria.org/PublicApi/ | `data/inec/index.json`, `data/inec/states/*.json` |
| PU coordinates (163,168 PUs) | INEC CVR PU locator, via github.com/kcemenike/find-my-polling-unit | merged by INEC PU id |
| Candidate portraits (9) | Wikimedia Commons (licence + author stored per image) | `public/candidates/` |
| Nigeria state map | SVG supplied by the project owner | `lib/nigeriaPaths.ts` |

- Any race INEC has not published shows **"Official INEC Candidate List Pending"**. Candidates are never invented.
- Candidates without a verified, freely licensed portrait are shown with their party's official logo.
- Councillorship elections are run by the State Independent Electoral Commissions (SIECs), not INEC.
- Chart colours are an app palette, not official party colours.

## Evidence-weighted collective consensus

| Evidence | Weight |
| --- | --- |
| 10-second announcement video | +45 |
| Result sheet (EC8A) photo | +40 |
| GPS within 500 m of the INEC PU coordinates | +15 |

- A PU becomes Citizen-Verified only with at least 3 matching evidence-backed reports and a combined weight of at least 200. A single upload can never lock a PU.
- If a rival evidence-backed cluster has at least 2 reports and at least 50% of the leading weight, the PU is marked **Disputed**.
- Each reporter can submit once per PU per race. Re-used media (matched by SHA-256) earns no weight.
- Only Citizen-Verified PUs count towards state and national tallies.

## API

- `GET /api/inec/directory[?state=LA[&lga=01[&ward=01]]][&live=1]` returns the INEC directory. Add `live=1` to proxy INEC's CVR API; results are cached for 24 h and fall back to the bundled snapshot.
- `GET /api/inec/parties`, `GET /api/inec/candidates[?tier=&state=&constituency=]`, `GET /api/inec/nearest?lat=&lng=`
- `GET /api/results?tier=&state=&constituency=` returns citizen tallies and the official race.
- `GET /api/polling-units[?state=&lga=[&ward=]] | ?id=SS/LL/WW/PPP` returns PU status and the evidence drawer.
- `POST /api/submissions` submits a citizen report: `{ puCode, tier, constituency?, votes:{ACRONYM:n}, accredited, valid, rejected, … }`.
- `POST /api/telegram/webhook`

## Storage

Runtime submissions are held **in memory**, so serverless instances reset on cold start. Before election day, connect Postgres (for example Neon) for submissions and Vercel Blob for media. Only `lib/store.ts` needs to change.

## Environment (optional)

- `TELEGRAM_BOT_TOKEN`: enables HMAC validation of the Mini App's initData.
- `TELEGRAM_WEBHOOK_SECRET`: locks the webhook.
- `APP_URL`

## Develop

```bash
npm install && npm run dev
npx tsc --noEmit && npm run build
```
