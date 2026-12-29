# bench: measuring brandscrape on many sites

Tools to measure brandscrape on hundreds of live sites, and to grade its output against a neutral reference visit.
They are not part of the npm package.

## Reliability

| Script | Does | Network |
|---|---|---|
| `capture.mjs` | captures a domain set through `capture()` (probe + full-page screenshot, US geo) | yes, 5 credits a site |
| `audit.mjs` | checker v1: 17 automatic checks per capture, written to `audit.json` and `audit.md` | no |
| `audit2.mjs` | checker v2: v1 with its known false positives fixed, plus checks against the live page ([AUDIT2.md](AUDIT2.md)) | no |
| `measure.mjs` | scoring CPU time, payload sizes, in-page and end-to-end times; `--brands` writes each brand.json | no |
| `validate.mjs` | probes or brand.json files against `schema/*.schema.json` | no |
| `fingerprint.mjs` | fingerprints of the code and the checker, to record before a held-out run | no |

```bash
export SCRAPEDO_TOKEN=...      # or --env path/to/.env (SCRAPEDO_TOKEN= or SCRAPE_DO_TOKEN=); never printed
node bench/capture.mjs --domains sets/C.json --out bench-out/C --concurrency 6
node bench/audit.mjs   bench-out/C
node bench/measure.mjs bench-out/C --json bench-out/C/measure.json
node bench/validate.mjs probe bench-out/C
node bench/fingerprint.mjs
```

The domain file is `{"categories": {"travel": ["delta.com", ...], ...}}` or a plain array. `--set A` keeps the even
positions in each category, `--set B` the odd ones. Captures resume: a saved `<domain>.json` is skipped. Keep big
outputs off the system disk: a full-page PNG is about 3 MB, and up to 11 MB.

Each capture gets one status:

| Status | Meaning |
|---|---|
| pass | every check passes |
| flagged | a check fails, but brandscrape warned about it (a `WARNINGS` code), so the caller knows |
| silently wrong | a check fails with no warning: the case to fix first |

## Grading against a reference visit (`compare/`)

brandscrape's output is graded field by field against a neutral reference visit: one Scrape.do browser request per
site that runs `ref-page.js` (not brandscrape code) and takes four screenshots. The fields, the mapping and the
thresholds are in [compare/CHECKS.md](compare/CHECKS.md). `compare.py` refuses to grade when `CHECKS.md` does not
match its hash in `CHECKS.sha256`.

| Script | Does |
|---|---|
| `pool.mjs`, `pool-candidates.json` | builds domain sets: checks each candidate, picks 80 per category in a seeded order, splits them into sets and records each set's sha256 |
| `capture.mjs` | brandscrape captures of a set, from this checkout or a frozen copy (`--code`) |
| `outputs.mjs` | brandscrape's output files for recorded captures |
| `refvisit.mjs`, `ref-page.js` | the reference visits |
| `compare.py` | grades brandscrape's fields against the reference: right, wrong, missing or flagged |
| `refchecks.py`, `previewsim.py` | the button, font and preview checks of checker v2 |
| `cards.py`, `JUDGE.txt`, `unblind.mjs` | cards for judges (the live first screen above the extracted values), their instructions, and the tally with 95% intervals |
| `eyecheck.py`, `EYECHECK.txt`, `eyetally.mjs` | the preview eye check: cards, instructions and tally |

The Python scripts need Pillow, numpy and Playwright (`pip install pillow numpy playwright`, then
`playwright install chromium`). Run them with `python -P` from the repository root.

## Held-out protocol

The score that counts is the one on sites nobody looked at while fixing.

| Step | Rule |
|---|---|
| 1. Pre-register | Write down the bar, the sets and the checks before any capture. Hash the held-out domain files (sha256) and keep the hashes. |
| 2. Split | Fix on development sets only. Never open the held-out files while fixing. |
| 3. Freeze | Run `node bench/fingerprint.mjs` and record the fingerprints and the base commit. No edits to `src/` or the checker until step 5 is done. |
| 4. Fresh set | Capture the held-out set once, with the frozen code (`--concurrency 6`, US geo), on the same day as its reference visits. |
| 5. Score once | Run the frozen checker and report what comes out. A checker bug found now is fixed for the next round, never applied to this one. |
| 6. Eye check | Put a sample of passes next to their live first screen and grade them per `compare/EYECHECK.txt`: the checker cannot see everything (missing pictures, overlapping words). |
| 7. Log | Numbers, credits and failures by error code go into a run log. |
