# Contributing to Veris

Thanks for helping. Bug reports, calculation questions, missing tokens and pull requests are all welcome.

## Before you open a pull request

- Open an issue first for anything bigger than a small fix, so we can agree on the approach.
- Run the checks:

  ```sh
  npm test                 # repo root: engine tests
  cd webapp
  npx tsc --noEmit
  npx eslint .
  ```

- Keep each pull request to one change, and explain what it changes and why.

## Rules the code follows

- **Calculations decide.** Report numbers come only from the engine in `src/`. AI or human text may explain them, never change them.
- **Change the engine in `src/`, not in `webapp/lib/engine`.** The app's copy is synced from `src/` before every build (`npm run sync-engine`), and a test checks that the two match.
- **Bump `ENGINE_VERSION`** in `src/engine.ts` whenever a calculation changes.
- **Reports stay deterministic:** no timestamps or randomness in report output.
- **The database is the gatekeeper.** Row-level security is on with no policies; only the server key gets in, so every query must check the session's user itself. Schema changes go in a new numbered migration with a matching check file.
- **Never commit secrets** or real trade data. Keys go in `.dev.vars` (git-ignored).
- The engine runs directly on Node's type stripping: use `.ts` import paths and `import type`, and avoid enums, namespaces and parameter properties.

## Labels

| Label | Use for |
|---|---|
| `engine` | Report calculations and their results |
| `coaching` | AI coaching, the enclave check, the truth check |
| `prices` | Price candles, pools, the price worker |
| `registry` | Supported tokens and pools |
| `privacy` | Stored data, encryption, retention, deletion |

GitHub's standard labels (`bug`, `enhancement`, `good first issue` and so on) are used as usual.
