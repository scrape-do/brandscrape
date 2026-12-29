// `brandscrape/probe`: the in-page probe as an asset, for running it without this client (a hosted service,
// another browser backend). The probe is one JavaScript expression (an async IIFE) that takes a config object and resolves
// to the probe payload (schema/probe.schema.json). It reads the page and changes only that page's presentation
// (hides overlays, undoes scroll locks, drops dark-scheme rules); it never navigates, submits forms, reads cookies or
// storage, or sends data anywhere (its one fetch is a GET of a logo SVG the page references).
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { probeSource, packedProbe, PROBE_VERSION, MAX_REQUEST_URL, MEASURED_URL_CAP } from './probe/index.js';
import { buildScrapeDoRequest, probeActions, queryValue, SCRAPEDO_API } from './runner/request.js';

/** Absolute path of the probe's source file (readable, commented; probeSource() is the compacted form that is sent). */
export const PROBE_FILE = fileURLToPath(new URL('./probe/browser.js', import.meta.url));

/** The config the probe reads, with the values the client uses. */
export const PROBE_DEFAULTS = Object.freeze({ width: 1440, height: 900, budget: 30000, wait: 1500 });

/** The oldest probe payload version score() reads (v6 added the on-screen blocks the layout is built from); the newest is PROBE_VERSION. Static payloads have v: 'static'. */
export const MIN_PROBE_VERSION = 6;

/**
 * sha256 (hex) of the compacted probe without a config: the identity of a probe build, for a script registry that
 * stores it by version.
 * @returns {string}
 */
export function probeSha256() {
  return createHash('sha256').update(probeSource()).digest('hex');
}

export { probeSource, packedProbe, PROBE_VERSION, MAX_REQUEST_URL, MEASURED_URL_CAP, buildScrapeDoRequest, probeActions, queryValue, SCRAPEDO_API };
