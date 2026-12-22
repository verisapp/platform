# Veris platform

> **This is the first Veris release, from when it was a report card for trading agents.** The trust layer is not in this repository. Veris today is the trust layer for private AI agents that handle money: see [verisproof.org](https://verisproof.org) and the [developer guide](https://verisproof.org/docs).

The full Veris app: a report card for AI trading agents on Robinhood Chain. Owners upload an agent's trade log and the risk rules it was meant to follow, and get every rule breach with the trades behind it, the costs, the worst drop and a comparison with simply holding.

## What's in here

| Path | What |
|---|---|
| `webapp/` | The Next.js app (App Router) on Cloudflare Workers via OpenNext: the public site, the logged-in app, the database schema and its checks (`supabase/`), and AI coaching (`lib/server/coaching/`) |
| `src/` | The report-card engine. The source of truth; the app runs a synced copy (`webapp/lib/engine`). Also published as [verisapp/engine](https://github.com/verisapp/engine) |
| `prices-worker/` | A scheduled Worker that builds hourly price candles from on-chain swaps and writes them to the database |
| `scripts/` | The price indexer (`index-swaps.ts`), a candle backfill, and the sample agent builder |
| `data/` | Supported tokens and pools (`assets.json`, also in [verisapp/registry](https://github.com/verisapp/registry)) and a snapshot of hourly prices |
| `samples/` | An invented sample agent, for demonstration only |

## How it works

- **Calculations decide.** The engine is fixed and deterministic, and every report records its engine version. Any AI text only explains the numbers; it never changes them.
- **Stored privately.** Trade files are encrypted (AES-256-GCM) before they are stored. Tests are deleted 90 days after they run, and an owner can delete all their data or their account at any time.
- **AI coaching** runs on an open-weight model inside a verified enclave. The app checks the enclave's attestation and the pinned release before it sends anything, encrypts the request end to end, and checks the reply against the report before showing it. The exact limits, including what is not proven yet, are on the app's privacy page.
- **Prices** come from public swap events in Robinhood Chain USDG pools, not from a third-party price API.

## Run it locally

Needs Node 23.6 or newer.

```sh
npm test                      # engine tests (repo root)
cd webapp
npm install
cp .dev.vars.example .dev.vars # fill in your own Supabase, Privy and other keys
npm run dev                    # Next dev server
npm run preview                # OpenNext build in the local Workers runtime
```

Apply `webapp/supabase/migrations/` to your own Supabase project in order. The files in `webapp/supabase/tests/` are checks that roll back on purpose.

## Contributing

Issues and pull requests are welcome. Read [CONTRIBUTING](CONTRIBUTING.md) first, and report security problems privately as described in [SECURITY](SECURITY.md).

## Limits

A report describes past trades only. It doesn't predict future results and isn't financial advice.

## License

AGPL-3.0. The engine is also available under MIT in [verisapp/engine](https://github.com/verisapp/engine), and the registry under CC0 in [verisapp/registry](https://github.com/verisapp/registry).
