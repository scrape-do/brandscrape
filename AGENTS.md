# AGENTS.md: working on the code of brandscrape

For contributors and the AI agents they work with. Commands run from the repository root.

Only here to install brandscrape or to run it for someone? Read [SETUP.md](SETUP.md) instead.

## From a fresh clone to a passing build

| # | Step | Command | Done when |
|---|---|---|---|
| 1 | Node.js 20.3 or newer (22 recommended) | `node --version` | it prints v20.3 or newer |
| 2 | Dependencies | `npm ci` | it ends without errors |
| 3 | Tests (offline, no credits) | `npm test` | `# fail 0` |
| 4 | Types | `npm run test:types` | it exits with 0 |
| 5 | A brand from a recorded page | `node bin/brandscrape.js --from-probe test/fixtures-v6/dropbox.com.json --out tmp/dropbox` | the summary says `Dropbox` and `primary #0061FE` |
| 6 | One live page (5 credits) | `node bin/brandscrape.js https://www.dropbox.com --out tmp/live`, with `SCRAPEDO_TOKEN` set | the summary says `source browser · 5 credits` |

On Windows, `npm test` needs Node 22 or newer: Node 20's test runner does not expand the file pattern there. CI runs
Node 20 and 22 on Linux ([.github/workflows/test.yml](.github/workflows/test.yml)).

Then: how a page becomes a brand guide, [docs/dev/how-it-works.md](docs/dev/how-it-works.md); the public API,
[docs/api.md](docs/api.md).

## Contributing

- Changes come in as pull requests: one change per pull request, with the reason for it.
- Maintainers review every pull request before it is merged. They may ask for changes, a test or a measurement.
- Run `npm test` and `npm run test:types` before you open one, and say in the pull request what they printed.
- A change to what brandscrape measures or scores comes with its numbers: `npm run eval` before and after, and for
  bigger changes a [bench](bench/README.md) run on sites the change was not tuned on.
- The hard rules below hold for every pull request.

## Repo map

| Path | What | Guide |
|---|---|---|
| `bin/brandscrape.js` | the command | [command-line.md](docs/command-line.md) |
| `src/index.js` | the library: `capture()`, `score()`, `brandscrape()` | [api.md](docs/api.md) |
| `src/probe/browser.js` | the probe: the script that runs inside the page and measures it | [how-it-works.md](docs/dev/how-it-works.md) |
| `src/probe/index.js`, `src/probe-asset.js` | packing the probe (the gzip loader, the reduced probe) and `brandscrape/probe` | [api.md](docs/api.md#the-probe-as-an-asset-brandscrapeprobe) |
| `src/scrapedo.js`, `src/runner/` | Scrape.do requests and retries; the runners (Scrape.do, local Playwright) | [api.md](docs/api.md#runners) |
| `src/score/` | scoring: colours, typography, layout, logo, layout trees, character | [how-it-works.md](docs/dev/how-it-works.md) |
| `src/static.js` | the HTML-only fallback | [how-it-works.md](docs/dev/how-it-works.md) |
| `src/export/` | `DESIGN.md`, `tokens.json`, `brand.css`, `guide.html`, `preview.html` | [outputs.md](docs/outputs.md) |
| `src/errors.js` | error codes and the warning catalogue | [api.md](docs/api.md#2-error-codes-stable-only-ever-added) |
| `src/ai/` | the optional `--ai` mode | [how-it-works.md](docs/dev/how-it-works.md) |
| `types/` | TypeScript types, generated from the JSDoc in `src/` by `npm run types` | |
| `schema/` | JSON Schemas for `brand.json` and the probe | |
| `test/` | unit, contract and schema tests; `test/fixtures*/` hold recorded public pages | |
| `scripts/eval.js` | the brand-colour scoreboard: `npm run eval` | |
| `scripts/rebuild_*.py` | the rebuild test: pages rebuilt from `DESIGN.md`, scored against the originals | [how-it-works.md](docs/dev/how-it-works.md#testing) |
| `bench/` | measuring on many sites, and grading the output against a reference visit | [bench/README.md](bench/README.md) |

## Hard rules

1. **Secrets.** The Scrape.do token lives in the environment or in a `.env` file, which is never committed. Never
   print, log or commit it. The request URL carries the token, so never log a request URL.
2. **Tests stay offline.** Tests run on recorded probes and stubbed fetches. No test may call the network or spend
   credits.
3. **Scoring is deterministic.** `score()` reads only its arguments: no clock, no randomness, no environment. The same
   probe gives byte-identical JSON.
4. **A probe change is a new probe version.** Every change to `src/probe/browser.js` bumps `PROBE_VERSION`, and
   `score()` keeps reading versions 6 and up. When the payload changes, record new fixtures with `bench/capture.mjs`.
5. **The request must fit.** Scrape.do refuses request URLs over about 64,000 characters. `test/capture.test.js` keeps
   the packed and the reduced probe under `MAX_REQUEST_URL`.
6. **Contracts only grow.** Error and warning codes are never renamed or removed (`test/api.test.js` checks the
   catalogue). `brand.json` changes stay additive within schema v1.
7. **Types follow the source.** After a JSDoc change in `src/`, run `npm run types` and commit `types/`.
8. **The `--ai` mode stays optional.** Its SDK is an optional peer dependency that only `src/ai/` imports, and every
   value a model sets is marked `source: "model"`.
9. **Personal data.** Recorded pages can carry people's names and e-mail addresses. Keep them out of fixtures, docs
   and reports: pick another page rather than edit values.

## Tests before calling anything done

```bash
npm test             # unit, contract and schema tests on recorded probes; no network
npm run test:types   # regenerates types/*.d.ts from the JSDoc, then compiles a TypeScript consumer against them
npm run eval         # brand-colour scoreboard: "TUNED ON 13/13" and "HELD OUT (quote this one) 7/8" today
```

The held-out line counts: those 8 sites were never used to tune the rules.
