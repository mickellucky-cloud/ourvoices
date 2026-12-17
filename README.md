# weRev — OurVoice · Nigerian Citizen Election Monitor

Telegram bot: [@Ourvotesmustcount_bot](https://t.me/Ourvotesmustcount_bot) · Live: https://ourvoice-omega.vercel.app

Dark-first command UI (Apple HIG typography & controls + operational-intelligence telemetry layout).

**Unofficial, citizen-monitored polling-unit results**, verified by collective photo and video evidence.

- **Public Web Portal** (`/`) — 5 election tiers (Presidential, Governorship, Senate, House of Reps, Councillorship), tile map of Nigeria's 36 states + FCT grouped by the 6 geopolitical zones (leading-party and reporting-coverage heatmaps), live running tally, candidate profile cards, state → LGA → ward → polling-unit drill-down and a **Polling Unit Evidence Drawer**.
- **Telegram Mini App** (`/miniapp`) — 4-step citizen field report: locate PU (GPS + manual) → enter announced count (auto-sum validation, live winner preview) → capture 10-second announcement video + Form EC8A photo (+ optional anonymous exit survey, kept separate from the tally) → consensus status. Works inside Telegram and in any mobile browser.

> ⚠️ All parties, candidates and seeded figures are **fictional illustrative demo data**. Replace `lib/data.ts` / `candidatesFor()` with INEC-published data before real use.

## Evidence-Weighted Collective Consensus

| Evidence | Weight |
| --- | --- |
| 10-second announcement video | +45 |
| Result sheet (EC8A) photo | +40 |
| GPS proximity to the PU | +15 |

- A submission is *evidence-backed* only with a photo or video (weight ≥ 40).
- **No single upload can lock a PU**: Citizen-Verified needs ≥ 3 matching evidence-backed reports with combined weight ≥ 200.
- Unsupported text-only claims never overwrite verified proof (counted as "overruled").
- A rival evidence-backed cluster (≥ 2 reports, ≥ 50% of leading weight) marks the PU **Disputed**.
- One submission per Telegram ID / device per PU per tier; re-used media files (SHA-256) earn no weight.
- Only Citizen-Verified PUs are added to state and national tallies.

Rules live in `lib/consensus.ts` (pure, storage-agnostic).

## API

- `GET /api/results?tier=presidential&state=LA` — national/state tallies, candidates, LGA/ward/PU summaries
- `GET /api/polling-units` — State → LGA → Ward → PU tree; `?id=<puId>&tier=<tier>` — evidence drawer
- `POST /api/submissions` — submit a citizen report (validated, weighted, consensus recomputed)
- `POST /api/telegram/webhook` — replies to `/start` with a Mini App button (reply-in-webhook, no token needed server-side)

## Storage

`lib/store.ts` keeps a seeded demo dataset plus **in-memory** runtime submissions (zero-config on Vercel). Serverless instances do not share memory and reset on cold start, so for election day plug in:
- **Postgres** (e.g. Neon via Vercel Marketplace) for submissions/surveys
- **Vercel Blob** for full-resolution photos/videos

Only `lib/store.ts` needs to change.

## Environment (optional)

See `.env.example`: `TELEGRAM_BOT_TOKEN` enables HMAC validation of Mini App `initData`; `TELEGRAM_WEBHOOK_SECRET` locks the webhook; `APP_URL` overrides the Mini App URL.

## Develop

```bash
npm install
npm run dev
npm run build && npx tsc --noEmit
```
